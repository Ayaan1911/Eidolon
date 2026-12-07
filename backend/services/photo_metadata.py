import math
from io import BytesIO

from PIL import ExifTags, Image

from models.schemas import PhotoMetadataResponse

# A file's size says nothing about its canvas: a few KB of PNG can describe billions of pixels,
# and Pillow decodes PNG pixels to find EXIF (measured: about 150 MB for 25 MP; the free host has
# 512 MB). So every format is capped by its declared size before any decode.
MAX_PIXELS = 25_000_000
# JPEG keeps its EXIF in the header and getexif() never decodes pixels (measured: 0.2 MB growth for
# a 200 MP file), so camera JPEGs may be larger. The ceiling is above the biggest phone sensors.
JPEG_MAX_PIXELS = 250_000_000
_JPEG_FORMATS = ("JPEG", "MPO")
Image.MAX_IMAGE_PIXELS = JPEG_MAX_PIXELS  # Pillow's own limit (it warns above this, fails at twice it)


class ImageTooLarge(ValueError):
    """The image declares more pixels than we accept for its format."""


# Sub-IFD pointer tags in the main EXIF table; stable IDs across the EXIF spec.
_EXIF_IFD_TAG = 0x8769
_GPS_IFD_TAG = 0x8825
_DATE_TIME_ORIGINAL_TAG = 0x9003


def _dms_to_decimal(dms: tuple, ref: object, axis: str) -> float | None:
    """Degrees/minutes/seconds to a signed decimal, or None if the EXIF data is not credible.
    axis is "lat" or "lon": a latitude must say N or S, a longitude E or W."""
    positive, negative, limit = ("N", "S", 90) if axis == "lat" else ("E", "W", 180)
    if isinstance(ref, bytes):
        ref = ref.decode("ascii", "ignore")
    if ref not in (positive, negative):
        return None
    try:
        degrees, minutes, seconds = (float(v) for v in dms)
    except (TypeError, ValueError, ZeroDivisionError):
        return None
    if not all(math.isfinite(v) and v >= 0 for v in (degrees, minutes, seconds)) or minutes >= 60 or seconds >= 60:
        return None
    decimal = degrees + minutes / 60 + seconds / 3600
    if decimal > limit:
        return None
    return -decimal if ref == negative else decimal


def extract_photo_metadata(image_bytes: bytes) -> PhotoMetadataResponse:
    try:
        image = Image.open(BytesIO(image_bytes))  # lazy: reads the header only
    except Image.DecompressionBombError:  # Pillow's own limit, at twice MAX_PIXELS
        raise ImageTooLarge("declared size is far over the limit") from None
    width, height = image.size  # the declared size, checked before any pixel is decoded
    limit = JPEG_MAX_PIXELS if image.format in _JPEG_FORMATS else MAX_PIXELS
    if width * height > limit:
        raise ImageTooLarge(f"{width}x{height} exceeds {limit} pixels")
    exif = image.getexif()

    if not exif:
        return PhotoMetadataResponse(has_location=False)

    tags = {ExifTags.TAGS.get(tag_id, tag_id): value for tag_id, value in exif.items()}

    device_parts = [tags.get("Make"), tags.get("Model")]
    device = " ".join(p.strip() for p in device_parts if isinstance(p, str) and p.strip()) or None

    exif_ifd = exif.get_ifd(_EXIF_IFD_TAG)
    captured_at = exif_ifd.get(_DATE_TIME_ORIGINAL_TAG) or tags.get("DateTime")
    captured_at = str(captured_at) if captured_at else None

    latitude = longitude = None
    gps_ifd = exif.get_ifd(_GPS_IFD_TAG)
    if gps_ifd:
        gps = {ExifTags.GPSTAGS.get(tag_id, tag_id): value for tag_id, value in gps_ifd.items()}
        lat_dms, lat_ref = gps.get("GPSLatitude"), gps.get("GPSLatitudeRef")
        lon_dms, lon_ref = gps.get("GPSLongitude"), gps.get("GPSLongitudeRef")
        if lat_dms and lon_dms:
            latitude = _dms_to_decimal(lat_dms, lat_ref, "lat")
            longitude = _dms_to_decimal(lon_dms, lon_ref, "lon")
            if latitude is None or longitude is None:  # one bad half makes the pair meaningless
                latitude = longitude = None

    return PhotoMetadataResponse(
        has_location=latitude is not None and longitude is not None,
        latitude=latitude,
        longitude=longitude,
        device=device,
        captured_at=captured_at,
    )
