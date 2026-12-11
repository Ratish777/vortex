from fastapi.testclient import TestClient

from app.main import app


def test_health_returns_ok() -> None:
    """GET /health should return 200 and expected service metadata."""
    client = TestClient(app)
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["service"] == "Vortex API"
    assert "version" in data
    assert data["mongodb"] in {"not_configured", "ok", "unreachable"}
