"""Guard checks must stop the smoke script before it can mutate an unintended stack."""

import json
import unittest
from unittest.mock import patch

import smoke_compose as smoke


class SmokeSafetyTests(unittest.TestCase):
    def test_local_environment_is_accepted(self):
        smoke.require_local_environment(dict(smoke.REQUIRED_ENV))

    def test_unsafe_environment_never_echoes_the_rejected_value(self):
        for key, value in (
            ("DATABASE_URL", "production-private-value"),
            ("EIDOLON_ENV", "production"),
            ("NTFY_TOPIC", "private-notification-topic"),
            ("PYTHON_DOTENV_DISABLED", "0"),
            ("PUBLIC_BASE_URL", "https://production.example"),
            ("ADMIN_KEY", "private-admin-value"),
        ):
            with self.subTest(key=key):
                env = {**smoke.REQUIRED_ENV, key: value}
                with self.assertRaises(RuntimeError) as error:
                    smoke.require_local_environment(env)
                self.assertNotIn(value, str(error.exception))

    def test_stale_running_container_stops_before_http_or_mutation(self):
        config = {"name": "eidolon-dev", "services": {"backend": {"environment": smoke.REQUIRED_ENV}}}
        actual = {**smoke.REQUIRED_ENV, "NTFY_TOPIC": "a-live-topic"}
        with (
            patch.object(smoke, "compose", return_value=json.dumps(config)) as compose,
            patch.object(smoke, "backend_python", return_value=json.dumps(actual)),
            patch.object(smoke, "request") as request,
        ):
            with self.assertRaises(RuntimeError):
                smoke.main()
            request.assert_not_called()
            compose.assert_called_once_with("config", "--format", "json")

    def test_failure_after_creating_fixture_attempts_only_its_cleanup(self):
        config = {"name": "eidolon-dev", "services": {"backend": {"environment": smoke.REQUIRED_ENV}}}
        replies = [
            b'{"status":"ready"}', b'{"status":"ok"}', b"<html></html>",
            b"", b'{"token":"local-token"}', b"[]",
            b'{"id":"fixture1","trap_url":"http://localhost:8001/trap/fixture1"}', b"",
        ]
        with (
            patch.object(smoke, "compose", return_value=json.dumps(config)) as compose,
            patch.object(smoke, "backend_python", side_effect=[json.dumps(smoke.REQUIRED_ENV), RuntimeError("insert failed")]),
            patch.object(smoke, "request", side_effect=replies) as request,
        ):
            with self.assertRaisesRegex(RuntimeError, "insert failed"):
                smoke.main()
            request.assert_called_with("/api/traps/fixture1", method="DELETE", token="local-token", expected=204)
            compose.assert_called_once_with("config", "--format", "json")


if __name__ == "__main__":
    unittest.main()
