---
title: HpLabs
colorFrom: blue
colorTo: purple
sdk: docker
app_port: 7860
pinned: false
short_description: End-to-end VAPT hunting platform for hpvuln.in by HackerPlus
---

# HpLabs — End-to-End VAPT Platform

Built by [HackerPlus](https://www.hackerplus.in) for hands-on vulnerability assessment and PoC verification against the live shared target [hpvuln.in](https://hpvuln.in).

> **Status:** Active Development — Testing Preview.

## Hugging Face Spaces (Docker) Deployment

- Uses **Docker** (`Dockerfile`) listening on port `7860` as non-root UID `1000`.
- Next.js runs in `output: "standalone"` mode with `better-sqlite3`, `jimp`, and `tesseract.js` bundled cleanly.
- **Note on Free Space Storage:** Free Hugging Face Spaces use ephemeral container storage, so `/app/data/hplabs.db` resets when the Space restarts or rebuilds. Use Hugging Face Spaces for development and functional testing; attach a persistent volume (e.g., AWS EC2 EBS) when moving to production.

## Optional Environment Variables (Space Secrets)

- `GEMINI_API_KEY` — Recommended: enables multimodal **Gemini Vision AI** (`gemini-2.5-flash`) to inspect annotated PoC images, zoomed marked ROI boxes, video keyframes, impact, and remediation.
- `OPENAI_API_KEY` — Optional fallback multimodal Vision AI (`gpt-4o-mini`) if `GEMINI_API_KEY` is not set. (Without either key, the local deterministic `jimp` + `tesseract.js` ROI OCR engine still runs automatically.)
- `HPVULN_PROOF_SECRET` — HMAC secret for verifying signed `X-HP-Hunter` proofs from `hpvuln.in`.
- `RESEND_API_KEY` — Enables OTP and transactional email delivery.
- `ALLOW_DEMO_LOGIN` — Keep unset / `false` in public production deployments.

## Local Development

```bash
npm install
npm run dev
```

For production builds on Windows sandboxes where Turbopack junctions may be restricted, run:

```bash
npx next build --webpack
```
