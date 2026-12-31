# BriefReady v2.0 — Rollback & Recovery Guide

**Protected Stable Release:** Tag `v1.0.0` → Commit **`ae1b082aa40aaa08eee8e83d2d065638cde3c3b8`** (`main`)  
**Pre-6E Development Checkpoint:** `develop/v2` → `17f70a7ffa65c4f220dad0d32233c8cc0a55938f`

## 1. Verified Recovery Artifacts

| Artifact | Path / Ref | Verified State |
|---|---|---|
| Stable production tag | `v1.0.0` (`ae1b082`) | Pushed to `origin`; **never** move or delete |
| Local v1.0.0 bundle | `C:\BriefReady-backups\briefready-v1.0.0.bundle` (`6,488,105 bytes`) | `git bundle verify` OK (complete history, zero `.env` secrets) |
| Local pre-6E v2 bundle | `C:\BriefReady-backups\briefready-v2-pre6e-17f70a7.bundle` (`13,396,921 bytes`) | `git bundle verify` OK |
| Local pre-UI v2 bundle (`e743513`) | `C:\BriefReady-backups\briefready-v2-pre-ui-e743513.bundle` (`15,818,012 bytes`) | `git bundle verify` OK |

## 2. Hosting Pair Compatibility Warning

- **`v1.0.0` frontend (`main`) ↔ `v1.0.0` backend (`main`):** Fully compatible baseline pair.
- **`v2.0` frontend (`develop/v2`) ↔ `v2.0` backend (`develop/v2`):** Required for `/translate`, `/transcribe`, `/voicetrace/align`, `/recommendations/*`, `/what-if/*`, and `/scopeguard/*`.
- **Never** leave `v2.0` frontend pointing at `v1.0.0` backend without verifying fallback banners, and **always** coordinate rollback of BOTH services as a matching pair if a P0/P1 regression occurs after release.

## 3. Rollback Procedures (Non-Destructive — Never Force-Push)

### Option A — Hosting Dashboard Rollback
1. **Vercel (`brief-ready-sepia-six`):** **Deployments → locate `ae1b082` → `⋯` → Instant Rollback.**
2. **Render (`briefready-backend`):** **Events / Deploys → locate last verified `ae1b082` deploy → Rollback** (if retained on plan; otherwise use Option B).
3. Verify `https://briefready-backend-o47a.onrender.com/api/v1/health` returns `HTTP 200` (`status: ok`) and `https://brief-ready-sepia-six.vercel.app/` loads with `0` console errors.

### Option B — Git Revert (Universal — Works on Free Tier)
```powershell
cd C:\BriefReady
git checkout main
git revert --no-commit <v2-merge-commit>..HEAD
git commit -m "revert: restore BriefReady v1.0.0 stable state"
git push origin main
```

### Option C — Clean Bundle Recovery
```powershell
git clone C:\BriefReady-backups\briefready-v1.0.0.bundle C:\BriefReady-recovered
cd C:\BriefReady-recovered
git checkout v1.0.0
```
*(Re-populate `backend/.env` securely — credentials are never stored inside Git bundles.)*

## 4. Rollback Triggers (Stop Rollout Immediately)
- `/api/v1/health` fails or returns HTTP `5xx` for > 2 minutes.
- Core typed workflow (`/analyze` → `/review` → `/brief` → PDF) breaks or loses verbatim quotes.
- CORS rejects the authorized Vercel origin or leaks credentials / stack traces.
- P0/P1 cross-project state leak or deleted-audio resurrection detected.

*Note: No disruptive production rollback drill was executed during Stage 6E; recovery bundles and commands were verified non-destructively.*
