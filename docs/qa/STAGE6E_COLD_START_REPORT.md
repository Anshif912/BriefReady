# Stage 6E — Render Cold-Start Report (`BLK-07`)

**Status:** **PENDING — GENUINE IDLE COLD START NOT YET MEASURED**  
**Date:** December 31, 2026

No synthetic keepalive pings or artificial restarts were executed, and no warm response was relabelled as a cold start.

## 1. Historical Baseline
- Stage 6B (`v1.0.0` prod) measured warm `/api/v1/health` responses only (`689 ms` first hit / `228 ms` warm).
- Render Free Tier sleeps after ~15 minutes of inactivity; typical cold-start window is 30–60 seconds (handled by frontend 90s timeout + honest 4.5s *"waking up"* message + preserved input + Cancel button).

## 2. Measurement Template (Populate After v2 Preview/Prod Idle Window)
- Last known request timestamp (UTC): *pending*
- Observed idle interval (minutes): *pending (≥ 15 min required)*
- First `/api/v1/health` HTTP status & duration: *pending*
- First `/api/v1/analyze` duration: *pending*
- Warm `/api/v1/health` duration: *pending*
- Warm `/api/v1/analyze` duration: *pending*
- Frontend loading notice, cancel & retry UX confirmed: *pending*
