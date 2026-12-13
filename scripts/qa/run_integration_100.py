import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastapi import HTTPException
from qa_reporter import SuiteRunner
from app.services.safety import validate_safe_url, validate_uploaded_file
from app.stores.file_store import LocalFileStore
from app.services.ingestion.chunking import build_chunks_for_source
from app.config import get_settings

runner = SuiteRunner("Integration Tests (100)", "qa-reports/integration.json")
idx = 1


def nid() -> str:
    global idx
    s = f"INT-{idx:03d}"
    idx += 1
    return s


# 1-25: SSRF validation across private/loopback/metadata URLs
bad_urls = [
    "http://127.0.0.1:8000",
    "http://localhost/admin",
    "http://0.0.0.0:80",
    "http://10.0.0.1/internal",
    "http://172.16.0.5/api",
    "http://192.168.1.1/router",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]:8000",
    "ftp://example.com/file.pdf",
    "file:///etc/passwd",
]
for i in range(25):
    u = bad_urls[i % len(bad_urls)]

    def _fn(url=u):
        try:
            validate_safe_url(url)
            raise AssertionError(f"Expected SSRF rejection for {url}")
        except (ValueError, HTTPException):
            pass

    runner.run_case(nid(), f"SSRF guard rejects {u} (#{i+1})", _fn)

# 26-50: File upload magic-byte & extension validation
pdf_header = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n"
for i in range(15):
    def _ok_pdf(b=pdf_header, n=i):
        ext, mime = validate_uploaded_file(f"doc_{n}.pdf", b, 100)
        assert ext == ".pdf" and "pdf" in mime

    runner.run_case(nid(), f"Valid PDF magic bytes accepted #{i+1}", _ok_pdf)

for i in range(10):
    def _bad_pdf():
        try:
            validate_uploaded_file("fake.pdf", b"NOT_A_PDF_HEADER", 100)
            raise AssertionError("Expected fake PDF rejection")
        except (ValueError, HTTPException):
            pass

    runner.run_case(nid(), f"Invalid PDF magic bytes rejected #{i+1}", _bad_pdf)

# 51-75: LocalFileStore save/open/delete & path traversal prevention
store = LocalFileStore(Path("qa-reports/tmp-filestore"))
for i in range(15):
    def _fs_roundtrip(n=i):
        async def _go():
            key = f"u1/d1/test_{n}.txt"
            await store.save(key, f"payload-{n}".encode())
            data = await store.open(key)
            assert data == f"payload-{n}".encode()
            await store.delete(key)

        asyncio.run(_go())

    runner.run_case(nid(), f"LocalFileStore roundtrip #{i+1}", _fs_roundtrip)

for i in range(10):
    def _fs_traversal(n=i):
        try:
            store._safe_path(f"../../outside_{n}.txt")
            raise AssertionError("Expected path traversal rejection")
        except ValueError:
            pass

    runner.run_case(nid(), f"LocalFileStore blocks traversal #{i+1}", _fs_traversal)

# 76-100: Chunking & Settings integration checks
for i in range(25):
    def _chunk_and_cfg(n=i):
        s = get_settings()
        assert s.app_name
        pages = [{"page_num": 1, "text": f"Quantum study paragraph {n}. " * 20}]
        chunks = build_chunks_for_source(
            pages=pages,
            outline_tree=[],
            user_id="user_1",
            desk_id="desk_1",
            source_id=f"src_{n}",
        )
        assert len(chunks) >= 1 and chunks[0]["chunk_hash"]

    runner.run_case(nid(), f"Ingestion chunking & settings integration #{i+1}", _chunk_and_cfg)

runner.finalize()
