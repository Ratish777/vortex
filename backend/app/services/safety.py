import hashlib
import ipaddress
from pathlib import Path
import socket
from urllib.parse import urljoin, urlparse

import httpx

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".pptx", ".txt", ".md", ".jpg", ".jpeg", ".png", ".webp"}

MIME_BY_EXT = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".txt": "text/plain",
    ".md": "text/markdown",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


def compute_sha256(data: bytes) -> str:
    """Return hex SHA-256 digest for file deduplication and caching."""
    return hashlib.sha256(data).hexdigest()


def validate_uploaded_file(filename: str, data: bytes, max_upload_mb: int) -> tuple[str, str]:
    """
    Validate file extension, size limit, and magic bytes (F6).
    Returns (extension, mime_type) or raises ValueError.
    """
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type '{ext}'. Allowed: pdf, docx, pptx, txt, md, jpg, jpeg, png, webp."
        )

    max_bytes = max_upload_mb * 1024 * 1024
    if len(data) == 0:
        raise ValueError("Uploaded file is empty.")
    if len(data) > max_bytes:
        raise ValueError(f"File exceeds max upload limit of {max_upload_mb} MB.")

    if ext == ".pdf":
        if not data.lstrip()[:8].startswith(b"%PDF-"):
            raise ValueError("Invalid PDF magic bytes.")
    elif ext in {".docx", ".pptx"}:
        if not data.startswith(b"PK\x03\x04") and not data.startswith(b"PK\x05\x06"):
            raise ValueError(f"Invalid {ext} archive magic bytes.")
    elif ext in {".jpg", ".jpeg"}:
        if not data.startswith(b"\xff\xd8\xff"):
            raise ValueError("Invalid JPEG image magic bytes.")
    elif ext == ".png":
        if not data.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError("Invalid PNG image magic bytes.")
    elif ext == ".webp":
        if len(data) < 12 or not (data.startswith(b"RIFF") and data[8:12] == b"WEBP"):
            raise ValueError("Invalid WebP image magic bytes.")
    elif ext in {".txt", ".md"}:
        if b"\x00" in data[:4096]:
            raise ValueError("Binary bytes detected in text/markdown file.")
        try:
            data.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise ValueError("Text/markdown file must be valid UTF-8.") from exc

    return ext, MIME_BY_EXT[ext]


def validate_safe_url(raw_url: str) -> str:
    """
    SSRF guard for fetched URLs (F6): allow http/https only and reject
    loopback, private, link-local, multicast, reserved, and metadata hosts.
    """
    parsed = urlparse(raw_url.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("Only valid http/https URLs are allowed.")

    host = parsed.hostname.lower()
    if host in {"localhost", "metadata.google.internal"}:
        raise ValueError("Private or local hostnames are blocked.")

    # Direct IP literal check before DNS lookup.
    try:
        literal_ip = ipaddress.ip_address(host.strip("[]"))
        _assert_public_ip(literal_ip)
        return parsed.geturl()
    except ValueError as exc:
        if "Blocked non-public IP" in str(exc):
            raise

    try:
        infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80))
    except socket.gaierror as exc:
        raise ValueError(f"Could not resolve hostname '{host}'.") from exc

    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        _assert_public_ip(ip)

    return parsed.geturl()


def _assert_public_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> None:
    if (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
        or str(ip) == "169.254.169.254"
    ):
        raise ValueError(f"Blocked non-public IP address ({ip}).")


def fetch_url_safely(
    raw_url: str,
    *,
    max_redirects: int = 5,
    max_bytes: int = 10 * 1024 * 1024,
    timeout_seconds: float = 15.0,
    transport: httpx.BaseTransport | None = None,
) -> tuple[str, bytes]:
    """
    Fetch an HTTP/HTTPS URL safely (F6): validates initial host and re-checks every
    redirect target before following, enforcing timeout and byte size limits.
    """
    current_url = validate_safe_url(raw_url)
    with httpx.Client(follow_redirects=False, timeout=timeout_seconds, transport=transport) as client:
        for _ in range(max_redirects + 1):
            resp = client.get(current_url)
            if resp.status_code in {301, 302, 303, 307, 308}:
                loc = resp.headers.get("location")
                if not loc:
                    raise ValueError("Redirect missing Location header.")
                next_url = urljoin(current_url, loc)
                current_url = validate_safe_url(next_url)
                continue
            resp.raise_for_status()
            content = resp.content
            if len(content) > max_bytes:
                raise ValueError(f"Fetched page exceeds {max_bytes // (1024 * 1024)} MB cap.")
            return current_url, content
    raise ValueError("Too many redirects.")
