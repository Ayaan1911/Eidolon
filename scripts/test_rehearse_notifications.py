"""Notification rehearsal guards, cancellation and failure cleanup. No network or Docker calls."""

import contextlib
import io
import json
import unittest
from unittest.mock import patch

import rehearse_notifications as rehearsal

smoke = rehearsal.smoke
TEST_TOPIC = "eidolon-rehearsal-" + "a" * 32
CONFIG = {"name": "eidolon-dev", "services": {"backend": {"environment": smoke.REQUIRED_ENV}}}


class NotificationRehearsalTests(unittest.TestCase):
    def setUp(self):
        self.stack = contextlib.ExitStack()
        self.addCleanup(self.stack.close)
        self.output = self.stack.enter_context(contextlib.redirect_stdout(io.StringIO()))
        self.compose = self.stack.enter_context(patch.object(smoke, "compose", return_value=json.dumps(CONFIG)))
        self.running = self.stack.enter_context(patch.object(rehearsal, "running_environment", return_value=dict(smoke.REQUIRED_ENV)))
        self.request = self.stack.enter_context(patch.object(smoke, "request", return_value=b'{"status":"ready"}'))
        self.enable = self.stack.enter_context(patch.object(rehearsal, "enable_test_topic"))
        self.restore = self.stack.enter_context(patch.object(rehearsal, "restore_notifications_disabled"))
        self.prompt = self.stack.enter_context(patch("builtins.input", return_value="cancel"))
        self.stack.enter_context(patch.object(rehearsal.secrets, "token_hex", side_effect=["a" * 32, "b" * 8]))

    def full_rehearsal(self, received):
        self.prompt.side_effect = ["SEND", received]
        self.running.side_effect = [dict(smoke.REQUIRED_ENV), {**smoke.REQUIRED_ENV, "NTFY_TOPIC": TEST_TOPIC}]
        self.request.side_effect = [
            b'{"status":"ready"}', b'{"token":"local-session"}',
            b'{"id":"abc12345","trap_url":"http://localhost:8001/trap/abc12345"}',
            b"<html></html>", b'{"token":"local-decoy-test"}', b"",
            b'[{"trap_id":"abc12345"}]', b"",
        ]

    def test_production_shaped_running_environment_stops_before_prompt(self):
        self.running.return_value = {**smoke.REQUIRED_ENV, "DATABASE_URL": "private-production-value"}
        with self.assertRaises(RuntimeError) as error:
            rehearsal.main()
        self.assertNotIn("private-production-value", str(error.exception))
        self.prompt.assert_not_called()
        self.request.assert_not_called()
        self.enable.assert_not_called()

    def test_cancel_does_not_enable_notifications_or_create_a_trap(self):
        rehearsal.main()
        self.enable.assert_not_called()
        self.restore.assert_not_called()
        self.request.assert_called_once_with("/ready")
        self.assertIn("Cancelled", self.output.getvalue())

    def test_wrong_topic_in_running_container_is_rejected(self):
        env = {**smoke.REQUIRED_ENV, "NTFY_TOPIC": "private-existing-topic"}
        with self.assertRaises(RuntimeError) as error:
            rehearsal.require_test_environment(env, TEST_TOPIC)
        self.assertNotIn("private-existing-topic", str(error.exception))

    def test_override_failure_still_restores_notifications_disabled(self):
        self.prompt.return_value = "SEND"
        self.enable.side_effect = RuntimeError("failed to recreate")
        with self.assertRaisesRegex(RuntimeError, "failed to recreate"):
            rehearsal.main()
        self.restore.assert_called_once_with()
        self.request.assert_called_once_with("/ready")

    def test_unconfirmed_receipt_is_never_a_pass_and_cleans_up(self):
        self.full_rehearsal("NO")
        rehearsal.main()
        self.assertIn("UNVERIFIED:", self.output.getvalue())
        self.assertNotIn("PASS:", self.output.getvalue())
        self.request.assert_called_with("/api/traps/abc12345", method="DELETE", token="local-session", expected=204)
        self.restore.assert_called_once_with()

    def test_confirmed_receipt_checks_both_paths_then_cleans_up(self):
        self.full_rehearsal("YES")
        rehearsal.main()
        calls = self.request.call_args_list
        self.assertTrue(any(call.args == ("/trap/abc12345",) for call in calls))
        self.assertTrue(any(call.args == ("/api/internal/verify",) and call.kwargs.get("expected") == 401 for call in calls))
        self.assertIn("PASS: operator confirmed", self.output.getvalue())
        self.assertIn("Production notification delivery remains unverified", self.output.getvalue())
        self.restore.assert_called_once_with()

    def test_fixture_cleanup_failure_still_restores_disabled_settings(self):
        self.full_rehearsal("YES")
        self.request.side_effect = [
            b'{"status":"ready"}', b'{"token":"local-session"}',
            b'{"id":"abc12345","trap_url":"http://localhost:8001/trap/abc12345"}',
            b"<html></html>", b'{"token":"local-decoy-test"}', b"",
            b'[{"trap_id":"abc12345"}]', RuntimeError("cleanup failed"),
        ]
        with self.assertRaisesRegex(RuntimeError, "cleanup failed"):
            rehearsal.main()
        self.restore.assert_called_once_with()
        self.assertNotIn("PASS:", self.output.getvalue())

    def test_no_pass_if_runtime_notification_setting_was_not_restored(self):
        self.full_rehearsal("YES")
        self.restore.side_effect = RuntimeError("restoration failed")
        with self.assertRaisesRegex(RuntimeError, "restoration failed"):
            rehearsal.main()
        self.assertNotIn("PASS:", self.output.getvalue())


class OverrideTests(unittest.TestCase):
    def test_existing_topic_is_rejected_before_calling_docker(self):
        with patch.object(rehearsal.subprocess, "run") as run:
            with self.assertRaises(RuntimeError):
                rehearsal.enable_test_topic("private-existing-topic")
            run.assert_not_called()

    def test_valid_topic_uses_stdin_override_and_only_recreates_backend(self):
        with patch.object(rehearsal.subprocess, "run") as run:
            run.return_value.returncode = 0
            rehearsal.enable_test_topic(TEST_TOPIC)
            args, kwargs = run.call_args
            self.assertNotIn(TEST_TOPIC, args[0])
            self.assertIn("--no-deps", args[0])
            self.assertEqual(args[0][-1], "backend")
            self.assertEqual(json.loads(kwargs["input"]), {"services": {"backend": {"environment": {"NTFY_TOPIC": TEST_TOPIC}}}})


if __name__ == "__main__":
    unittest.main()
