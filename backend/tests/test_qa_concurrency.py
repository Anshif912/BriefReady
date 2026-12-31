"""Controlled local concurrency & resource-limit tests (zero external AI calls)."""

import asyncio
import time

import httpx

from app.config import Settings
from app.main import create_app


async def test_controlled_local_concurrency_levels_1_3_5_10():
    settings = Settings(
        _env_file=None,
        gemini_api_key="",
        groq_api_key="",
        ai_max_concurrent_requests=4,
        rate_limit_requests_per_minute=30,
        ai_fallback_enabled=True,
    )
    app = create_app(settings)
    transport = httpx.ASGITransport(app=app)
    payload = {
        "projectName": "Concurrency Check",
        "rawText": "We need a restaurant booking website with digital menu and table reservation form ASAP.",
    }

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        for level in (1, 3, 5, 10):
            t0 = time.monotonic()
            responses = await asyncio.gather(
                *[client.post("/api/v1/analyze", json=payload) for _ in range(level)]
            )
            elapsed_ms = (time.monotonic() - t0) * 1000
            statuses = [r.status_code for r in responses]
            ok_count = sum(1 for s in statuses if s == 200)
            err_5xx = sum(1 for s in statuses if s >= 500)
            assert err_5xx == 0, f"Unexpected 5xx at concurrency={level}: {statuses}"
            assert ok_count == level, f"Expected all 200 under 30 rpm cap at level={level}, got {statuses}"
            print(f"CONCURRENCY n={level}: {ok_count}/{level} HTTP 200, 0 5xx, elapsed={elapsed_ms:.1f}ms")

        # Exceed rate limit deliberately and confirm clean 429 + safe error body
        app.state.rate_limiter.reset()
        app.state.rate_limiter.max_requests = 3
        burst = await asyncio.gather(*[client.post("/api/v1/analyze", json=payload) for _ in range(6)])
        codes = sorted(r.status_code for r in burst)
        assert codes == [200, 200, 200, 429, 429, 429]
        for r in burst:
            if r.status_code == 429:
                assert r.json()["error"]["code"] == "RATE_LIMITED"
