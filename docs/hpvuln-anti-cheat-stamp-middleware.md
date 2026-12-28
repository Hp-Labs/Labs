# Drop-In Rotating Anti-Cheat Stamp Middleware for `hpvuln.in`

Because `HpVuln.in` runs separately from `hplabs-app`, copy this snippet into your `hpvuln.in` backend and configure the **exact same `HPVULN_PROOF_SECRET`** on both `hpvuln.in` and `hplabs-app` (`.env.local` / Hugging Face Space Secrets / AWS EC2 env).

## What This Guarantees (Permanent Anti-Cheat)
Every user, every request, and every API response on `hpvuln.in` receives a unique cryptographically signed stamp:

```http
Server: nginx/1.2 (HP-9F3A2C-694F2A10-7B1D4E09A1B2)
X-HP-Server-Stamp: HP-9F3A2C-694F2A10-7B1D4E09A1B2
```

- **Format:** `HP-<NONCE6>-<TSHEX8>-<SIG12>`
  - `NONCE6` = `crypto.randomBytes(3)` (changes on EVERY request & EVERY API)
  - `TSHEX8` = Unix timestamp in hex (30-minute anti-replay expiry)
  - `SIG12` = first 12 hex chars of `HMAC-SHA256(HPVULN_PROOF_SECRET, userId|METHOD|path|status|evidenceTag|NONCE6|TSHEX8)`
- **Cannot be edited or forged:** Changing `nginx/1.2` → `Apache/2.4`, changing 1 character in `HP-...`, changing `403` → `200`, copying another user's screenshot, or replaying a used stamp **all fail mathematically** inside `hplabs-app` (`src/lib/hpvuln/hpTokenEngine.ts` + SQLite `hpvuln_used_tokens`).
- **Reverse-proxy safety:** Cloudflare / Vercel sometimes overwrite the `Server:` header. Always emit `X-HP-Server-Stamp` alongside `Server:` so the rotating stamp survives in Burp Suite.
- **Vulnerability naming:** Confirmed findings in HpLabs automatically include the verified stamp tag (e.g. `Server Version Disclosure [HP-9F3A2C-694F2A10-7B1D4E09A1B2]`). Per-user deduplication stays strictly `UNIQUE(user_id, vuln_id)`.

## Drop-In Helper (Node.js / Express / Next.js Route Handler)

```ts
import crypto from "crypto";

export function mintHpStamp(params: {
  userId: string;        // hpvuln hunter user ID (from cookie / session / ?hunter=)
  method: string;        // GET, POST, ...
  endpointPath: string;  // e.g. /api/users/3
  httpStatus: number;    // e.g. 200
  evidenceTag?: string;  // e.g. "nginx/1.2" or "Express/4.18"
}): { token: string; serverHeader: string } {
  const secret = process.env.HPVULN_PROOF_SECRET;
  if (!secret) throw new Error("HPVULN_PROOF_SECRET missing on hpvuln.in");

  const normPath = (params.endpointPath.split("?")[0].replace(/\/+$/, "") || "/").toLowerCase();
  const nonce = crypto.randomBytes(3).toString("hex").toUpperCase();
  const tsHex = Math.floor(Date.now() / 1000).toString(16).toUpperCase().padStart(8, "0");

  const canonical = [
    params.userId.trim(),
    params.method.trim().toUpperCase(),
    normPath,
    String(params.httpStatus),
    (params.evidenceTag ?? "").trim().toLowerCase(),
    nonce,
    tsHex,
  ].join("|");

  const sig = crypto
    .createHmac("sha256", secret)
    .update(canonical)
    .digest("hex")
    .slice(0, 12)
    .toUpperCase();

  const token = `HP-${nonce}-${tsHex}-${sig}`;
  const serverHeader = params.evidenceTag
    ? `${params.evidenceTag} (${token})`
    : token;

  return { token, serverHeader };
}
```

### Example Usage (Express Middleware)

```ts
app.use((req, res, next) => {
  const userId = req.cookies?.hp_user_id || req.header("x-hp-user-id") || "anonymous";
  const evidenceTag = "nginx/1.2"; // intentionally disclosed demo version on hpvuln.in
  const origEnd = res.end;

  res.end = function (...args) {
    if (!res.headersSent) {
      const { token, serverHeader } = mintHpStamp({
        userId,
        method: req.method,
        endpointPath: req.path,
        httpStatus: res.statusCode,
        evidenceTag,
      });
      res.setHeader("Server", serverHeader);
      res.setHeader("X-HP-Server-Stamp", token);
    }
    return origEnd.apply(this, args);
  };
  next();
});
```

### Environment Setup on Both Apps
Generate one strong secret:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Set `HPVULN_PROOF_SECRET=<that-secret>` on **both**:
1. `hpvuln.in` server environment
2. `hplabs-app` server environment (`.env.local` / Hugging Face Space Secrets / AWS EC2)

> **Security rule:** Never expose `HPVULN_PROOF_SECRET` in client-side JavaScript or `NEXT_PUBLIC_*` vars, and never add a public endpoint that mints stamps on demand for arbitrary paths/status codes.
