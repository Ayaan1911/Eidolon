"""The photo path must refuse images by their declared size before any pixel is decoded.

Decoding is where memory goes: a tiny file can describe a huge canvas. These tests build
header-only or tiny images in memory (no real photos) and check three things: the image is
refused cleanly, no pixel decode ever starts, and one parse runs at a time.

Run from backend/:  python -m pytest test_photo_pixel_cap.py
"""

import asyncio
import struct
import threading
import time
import zlib
from io import BytesIO

import httpx
import pytest
from PIL import Image, ImageFile

import main
from routers import exposure
from services import photo_metadata
from test_photo_metadata import make_jpeg, upload


def png_header_only(width: int, height: int) -> bytes:
    """A PNG that declares width x height but carries almost no data."""

    def chunk(kind: bytes, data: bytes) -> bytes:
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(b"\x00")) + chunk(b"IEND", b"")


@pytest.fixture
def no_decode(monkeypatch):
    """Fail the test if Pillow starts decoding pixels."""

    def forbidden(self, *args, **kwargs):
        raise AssertionError("pixel decode started")

    monkeypatch.setattr(ImageFile.ImageFile, "load", forbidden)


def jpeg_declaring(width: int, height: int) -> bytes:
    """A tiny grayscale JPEG whose header is rewritten to declare width x height."""
    buf = BytesIO()
    Image.new("L", (16, 16)).save(buf, "JPEG")
    data = buf.getvalue()
    sof = bytes([0xFF, 0xC0, 0x00, 0x0B, 0x08])  # start-of-frame, 11 bytes, 8-bit, then height, width
    at = data.index(sof) + len(sof)
    return data[:at] + struct.pack(">HH", height, width) + data[at + 4 :]


def test_pillows_own_limit_is_the_largest_we_accept():
    assert Image.MAX_IMAGE_PIXELS == photo_metadata.JPEG_MAX_PIXELS >= photo_metadata.MAX_PIXELS


def test_png_declaring_a_huge_canvas_is_refused_before_decoding(client, no_decode):
    resp = upload(client, png_header_only(13000, 13000), "bomb.png")  # 169 megapixels, about 100 bytes
    assert resp.status_code == 413
    assert "megapixel" in resp.json()["detail"]


def test_non_jpeg_formats_keep_the_25_megapixel_cap(client, no_decode):
    side = int(photo_metadata.MAX_PIXELS**0.5) + 1
    assert upload(client, png_header_only(side, side), "big.png").status_code == 413


def test_big_phone_jpegs_are_accepted_without_decoding(client, no_decode):
    # A 200 MP camera JPEG: its EXIF sits in the header, so reading it never touches pixels.
    resp = upload(client, jpeg_declaring(16320, 12240))
    assert resp.status_code == 200 and resp.json()["has_location"] is False


def test_jpeg_over_its_own_cap_is_refused(client, no_decode):
    side = int(photo_metadata.JPEG_MAX_PIXELS**0.5) + 1
    assert upload(client, jpeg_declaring(side, side)).status_code == 413


def test_jpeg_far_over_the_cap_is_refused_not_a_500(client, no_decode):
    assert upload(client, jpeg_declaring(30000, 30000)).status_code == 413  # Pillow's own bomb error


def test_image_just_under_the_cap_still_works(client):
    buf = BytesIO()
    Image.new("L", (4000, 4000)).save(buf, "PNG")  # 16 megapixels, compresses to a few KB
    resp = upload(client, buf.getvalue(), "ok.png")
    assert resp.status_code == 200 and resp.json()["has_location"] is False


def test_normal_photo_is_unaffected(client):
    assert upload(client, make_jpeg(gps=True)).json()["has_location"] is True


def test_garbage_is_still_a_plain_400(client):
    assert upload(client, b"not an image").status_code == 400


def test_only_one_photo_is_parsed_at_a_time(monkeypatch):
    running, peak, lock = 0, 0, threading.Lock()

    def slow_parse(_data):
        nonlocal running, peak
        with lock:
            running += 1
            peak = max(peak, running)
        time.sleep(0.15)
        with lock:
            running -= 1
        return photo_metadata.PhotoMetadataResponse(has_location=False)

    monkeypatch.setattr(exposure, "extract_photo_metadata", slow_parse)
    exposure.limiter.reset()

    async def run():
        transport = httpx.ASGITransport(app=main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as http:
            files = {"file": ("a.jpg", make_jpeg(), "image/jpeg")}
            return await asyncio.gather(*(http.post("/api/exposure/photo", files=files) for _ in range(3)))

    responses = asyncio.run(run())
    assert [r.status_code for r in responses] == [200, 200, 200]
    assert peak == 1
