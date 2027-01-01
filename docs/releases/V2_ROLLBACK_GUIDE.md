# BriefReady v2.0 — Rollback & Recovery Guide

See the consolidated authoritative guide: [ROLLBACK_GUIDE.md](ROLLBACK_GUIDE.md).

**Quick Summary:**
- **Frozen V2 Production Frontend:** https://brief-ready-sepia-six.vercel.app/
- **Frozen V2 Production Backend:** https://briefready-v2-preview.onrender.com
- **Protected `v1.0.0` Target:** Tag `v1.0.0` (`9303abd`) → Commit **`ae1b082aa40aaa08eee8e83d2d065638cde3c3b8`**
- **Verified External Backups:** `briefready-v1.0.0.bundle`, `briefready-pre-merge-main-f0ee930.bundle`, `briefready-v2-pre-preview-523984b.bundle`

## Hosting Pair Compatibility
- **`v2.0` pair (current live):** `brief-ready-sepia-six.vercel.app` ↔ `briefready-v2-preview.onrender.com` (`ALLOWED_ORIGINS=https://brief-ready-sepia-six.vercel.app`, dedicated STT & Recommend keys configured).
- **`v1.0.0` pair (rollback target):** `brief-ready-sepia-six.vercel.app` (`ae1b082`) ↔ `briefready-backend-o47a.onrender.com` (`ae1b082`) OR `briefready-v2-preview.onrender.com` reverted to `ae1b082`.
- Never mix a `v2.0` frontend with a `v1.0.0` backend.

## Rollback Triggers
- `/api/v1/health` returns `5xx` or times out for > 2 minutes.
- Core typed workflow (`/analyze` → `/review` → `/brief` → PDF) fails or loses verbatim quotes.
- CORS rejects `https://brief-ready-sepia-six.vercel.app` or leaks secrets/stack traces.
- P0/P1 cross-project state leak or deleted-audio resurrection occurs.

*No disruptive production rollback drill was executed; recovery bundles and commands were verified non-destructively.*
