"""Integration tests for FastAPI routes (/health, /providers, /analyze)."""

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.providers.base import RawProviderResult
from tests.conftest import make_valid_payload


def test_health_and_providers_expose_no_secrets(base_settings: Settings):
    app = create_app(base_settings)
    client = TestClient(app)

    health = client.get("/api/v1/health")
    assert health.status_code == 200
    body = health.text
    assert base_settings.gemini_key_value not in body
    assert base_settings.groq_key_value not in body
    data = health.json()
    assert data["status"] == "ok"
    assert data["schemaVersion"] == "1.2.0-stage4"

    providers = client.get("/api/v1/providers")
    assert providers.status_code == 200
    assert providers.json()["fallbackOrder"] == ["gemini", "groq", "deterministic_rules"]


def test_analyze_empty_and_short_and_oversized_inputs(base_settings: Settings):
    app = create_app(base_settings)
    client = TestClient(app)

    r_empty = client.post("/api/v1/analyze", json={"projectName": "Empty", "rawText": "   "})
    assert r_empty.status_code == 400
    assert r_empty.json()["error"]["code"] == "EMPTY_REQUEST"

    r_short = client.post("/api/v1/analyze", json={"projectName": "Short", "rawText": "Too short."})
    assert r_short.status_code == 400
    assert r_short.json()["error"]["code"] == "REQUEST_TOO_SHORT"

    oversized = "We need a website. " * 900  # > 12,000 chars
    r_large = client.post("/api/v1/analyze", json={"projectName": "Large", "rawText": oversized})
    assert r_large.status_code == 413
    assert r_large.json()["error"]["code"] == "REQUEST_TOO_LARGE"


def test_analyze_returns_canonical_frontend_contract_without_fake_scores(base_settings: Settings):
    app = create_app(base_settings)

    async def fake_extract_raw(project_name, raw_text, timeout_seconds, repair_feedback=None):  # noqa: ARG001
        return RawProviderResult(
            provider="gemini",
            mode="ai_assisted",
            model_used="gemini-3.5-flash-lite",
            raw_json_text=make_valid_payload(
                quote="clinic appointment booking portal",
                title="Clinic appointment booking portal",
                description="Portal allowing patients to book clinic appointments.",
                include_dependency=True,
            ),
        )

    app.state.registry.gemini.extract_raw = fake_extract_raw
    client = TestClient(app)

    raw = "We need a clinic appointment booking portal where patients pick a doctor and time."
    resp = client.post("/api/v1/analyze", json={"projectName": "Pulse Clinic", "rawText": raw})
    assert resp.status_code == 200
    data = resp.json()

    assert data["schemaVersion"] == "1.2.0-stage4"
    assert data["mode"] == "ai_assisted"
    assert data["provider"] == "gemini"
    assert data["projectRequest"]["isSample"] is False
    assert data["projectRequest"]["rawText"] == raw
    # Never return sample bakery data for custom requests!
    assert "Briar & Crumb" not in str(data)
    # Stage 4 computes REAL deterministic PRS, RRPA, and dependency provenance!
    assert data["readiness"]["status"] == "ready"
    assert data["readiness"]["score"] is not None
    assert data["readiness"]["formulaId"] == "proposal_prs_v1"
    assert data["dependencyAnalysis"] is not None
    assert all(r["importanceWeight"] >= 1 and r["importanceWeight"] <= 5 for r in data["requirements"])
    # Verified UTF-16 offset round trip on source-backed requirement
    sourced = [r for r in data["requirements"] if r["evidence"]]
    assert len(sourced) >= 1
    ev = sourced[0]["evidence"][0]
    assert raw[ev["startOffset"] : ev["endOffset"]] == ev["quote"]


def test_analyze_no_keys_falls_back_to_rules_and_honest_banner():
    settings = Settings(_env_file=None, gemini_api_key="", groq_api_key="", ai_fallback_enabled=True)
    app = create_app(settings)
    client = TestClient(app)

    resp = client.post(
        "/api/v1/analyze",
        json={
            "projectName": "Dental App",
            "rawText": "We need a mobile app for dental clinic bookings with SMS reminders ASAP.",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["mode"] == "rule_based"
    assert data["provider"] == "deterministic_rules"
    assert data["metadata"]["fallbackUsed"] is True
    assert data["readiness"]["status"] == "ready"
    assert data["readiness"]["score"] is not None
    assert data["metadata"]["capabilities"]["extraction"] == "rule_based"
    assert data["metadata"]["capabilities"]["readinessScoring"] == "deterministic_prs_v1"


def test_rate_limiter_enforces_limit():
    settings = Settings(
        _env_file=None,
        gemini_api_key="",
        groq_api_key="",
        rate_limit_requests_per_minute=2,
    )
    app = create_app(settings)
    client = TestClient(app)
    payload = {"projectName": "Rate", "rawText": "We need a simple landing page for our school event."}

    assert client.post("/api/v1/analyze", json=payload).status_code == 200
    assert client.post("/api/v1/analyze", json=payload).status_code == 200
    blocked = client.post("/api/v1/analyze", json=payload)
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "RATE_LIMITED"
