// Canonical hpvuln.in Ground-Truth Vulnerability Registry (Single Source of Truth)
// Exact 6 categories:
//   Headers & Hardening | Disclosure | Auth & Roles | API / IDOR | Payload & Crypto | Injection / Critical
//
// Exact total severity weight = 100.0%:
//   P1-Critical: 4 x 9.0% = 36.0%
//   P2-High:     5 x 5.6% = 28.0%
//   P3-Medium:   6 x 3.5% = 21.0%
//   P4-Low:      6 x 1.5% =  9.0%
//   P5-Info:     6 x 1.0% =  6.0%
//   TOTAL (27 entries) = 100.0%

export type HpSeverityCode = "P1" | "P2" | "P3" | "P4" | "P5";
export type HpCategory =
  | "Headers & Hardening"
  | "Disclosure"
  | "Auth & Roles"
  | "API / IDOR"
  | "Payload & Crypto"
  | "Injection / Critical";

export const HP_CATEGORIES: HpCategory[] = [
  "Headers & Hardening",
  "Disclosure",
  "Auth & Roles",
  "API / IDOR",
  "Payload & Crypto",
  "Injection / Critical",
];

export type HpCryptoMode =
  | "none"
  | "encoding"
  | "aes_static"
  | "derived_obfuscated"
  | "hybrid_rsa_hmac";

export interface HpSeverityMeta {
  code: HpSeverityCode;
  label: string;
  shortLabel: string;
  weightPct: number;
  cvssRange: string;
  color: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
  badgeClass: string;
}

export const HP_SEVERITY_META: Record<HpSeverityCode, HpSeverityMeta> = {
  P1: {
    code: "P1",
    label: "P1-Critical",
    shortLabel: "Critical",
    weightPct: 36,
    cvssRange: "9.0 – 10.0",
    color: "#FF3358",
    bgClass: "bg-[#FF3358]/10",
    borderClass: "border-[#FF3358]/35",
    textClass: "text-[#FF8DA3]",
    badgeClass: "bg-[#FF3358]/15 text-[#FF8DA3] border-[#FF3358]/40",
  },
  P2: {
    code: "P2",
    label: "P2-High",
    shortLabel: "High",
    weightPct: 28,
    cvssRange: "7.0 – 8.9",
    color: "#F97316",
    bgClass: "bg-[#F97316]/10",
    borderClass: "border-[#F97316]/35",
    textClass: "text-[#FDBA74]",
    badgeClass: "bg-[#F97316]/15 text-[#FDBA74] border-[#F97316]/40",
  },
  P3: {
    code: "P3",
    label: "P3-Medium",
    shortLabel: "Medium",
    weightPct: 21,
    cvssRange: "4.0 – 6.9",
    color: "#F59E0B",
    bgClass: "bg-[#F59E0B]/10",
    borderClass: "border-[#F59E0B]/35",
    textClass: "text-[#FCD34D]",
    badgeClass: "bg-[#F59E0B]/15 text-[#FCD34D] border-[#F59E0B]/40",
  },
  P4: {
    code: "P4",
    label: "P4-Low",
    shortLabel: "Low",
    weightPct: 9,
    cvssRange: "0.1 – 3.9",
    color: "#38BDF8",
    bgClass: "bg-[#38BDF8]/10",
    borderClass: "border-[#38BDF8]/35",
    textClass: "text-[#7DD3FC]",
    badgeClass: "bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/40",
  },
  P5: {
    code: "P5",
    label: "P5-Info",
    shortLabel: "Info",
    weightPct: 6,
    cvssRange: "0.0",
    color: "#8B5CF6",
    bgClass: "bg-[#8B5CF6]/10",
    borderClass: "border-[#8B5CF6]/35",
    textClass: "text-[#C4B5FD]",
    badgeClass: "bg-[#8B5CF6]/15 text-[#C4B5FD] border-[#8B5CF6]/40",
  },
};

export const HP_SEVERITY_ORDER: HpSeverityCode[] = ["P1", "P2", "P3", "P4", "P5"];

export interface HpVulnEntry {
  id: string; // HPV-001 .. HPV-027
  title: string;
  severity: HpSeverityCode;
  cvssScore: number;
  category: HpCategory;
  cwe: string[];
  owasp: string;
  endpointPatterns: string[];
  httpMethods: string[];
  expectedStatuses: number[];
  evidenceKeywords: string[];
  /** If true, screenshot claims of missing header fail when this header regex IS present in OCR. */
  headerAlreadySetRegex?: string;
  /** If true, requires full complete HTTP header block ending marker (prevents half-cropped false positives). */
  requiresCompleteHeaderBlock?: boolean;
  /** If true, critical/logic bug benefits from server-side X-HP-Hunter proof hook against DevTools spoofing. */
  requiresSignedProof?: boolean;
  /** Recommends optional Before/After 2nd screenshot (e.g. IDOR id=2 -> id=3, role user -> admin). */
  recommendsBeforeAfter?: boolean;
  cryptoMode: HpCryptoMode;
  weightPct: number;
  xpReward: number; // Virtual bounty value ($)
  summary: string;
  remediation: string;
  triageUpgradeTip: string;
  escalationTarget?: string;
}

export const HPVULN_TARGET = {
  domain: "hpvuln.in",
  url: "https://hpvuln.in",
  ip: "216.198.79.1",
  sharedNotice:
    "Live hpvuln.in stays shared across all researchers. Confirmed findings update your individual SQLite Protection Twin (0%–100%) and virtual hardening status only.",
};

export const HPVULN_REGISTRY: HpVulnEntry[] = [
  // ── P1-Critical (4 × 9.0% = 36.0%) ─────────────────────────────────────
  {
    id: "HPV-001",
    title: "SQL Injection — Authentication Bypass & Data Extraction",
    severity: "P1",
    cvssScore: 9.8,
    category: "Injection / Critical",
    cwe: ["CWE-89"],
    owasp: "A03:2021 – Injection",
    endpointPatterns: ["/login", "/auth", "/api/auth", "/search", "/products", "/items", "/users", "/query"],
    httpMethods: ["POST", "GET"],
    expectedStatuses: [200, 302, 500],
    evidenceKeywords: ["union select", "or 1=1", "sqlite", "mysql", "syntax error", "sqli", "sql", "bypassed", "admin session"],
    requiresSignedProof: true,
    recommendsBeforeAfter: true,
    cryptoMode: "none",
    weightPct: 9.0,
    xpReward: 500,
    summary: "Untrusted input reaches a SQL statement without parameterization, enabling authentication bypass or cross-table extraction.",
    remediation: "Use parameterized prepared statements exclusively, enforce least-privilege DB accounts, and suppress raw database error messages.",
    triageUpgradeTip: "Include the injected parameter, before/after auth state, and affected query impact without dumping third-party records.",
    escalationTarget: "Confirmed P1-Critical ceiling.",
  },
  {
    id: "HPV-002",
    title: "Hybrid RSA+AES / Missing HMAC or Replay Bypass (Pre-Encryption Hook)",
    severity: "P1",
    cvssScore: 9.4,
    category: "Payload & Crypto",
    cwe: ["CWE-347", "CWE-327", "CWE-294"],
    owasp: "A02:2021 – Cryptographic Failures",
    endpointPatterns: ["/api/crypto", "/api/sign", "/api/verify", "/api/token", "/api/payment", "/api/webhook", "/api/secure"],
    httpMethods: ["POST", "PUT", "GET"],
    expectedStatuses: [200, 201, 401, 403],
    evidenceKeywords: ["hmac", "rsa", "aes", "hybrid", "replay", "nonce", "signature", "alg", "none", "forged", "pre-encryption", "key confusion"],
    requiresSignedProof: true,
    recommendsBeforeAfter: true,
    cryptoMode: "hybrid_rsa_hmac",
    weightPct: 9.0,
    xpReward: 550,
    summary: "Hybrid RSA+AES envelopes omit HMAC integrity verification or replay protection, enabling tampered pre-encryption payloads to execute as trusted.",
    remediation: "Apply Encrypt-then-MAC with constant-time verification, bind unique nonces with short TTLs against replay, and pin algorithms strictly server-side.",
    triageUpgradeTip: "Supply the exact envelope/token, algorithm, and signature or replay evidence in the Payload & Crypto verifier for deterministic math proof.",
    escalationTarget: "Confirmed P1-Critical ceiling.",
  },
  {
    id: "HPV-003",
    title: "Server-Side Template / Command Injection (RCE)",
    severity: "P1",
    cvssScore: 9.8,
    category: "Injection / Critical",
    cwe: ["CWE-78", "CWE-1336"],
    owasp: "A03:2021 – Injection",
    endpointPatterns: ["/api/exec", "/api/ping", "/api/tools", "/api/render", "/api/preview", "/api/template", "/ping"],
    httpMethods: ["POST", "GET"],
    expectedStatuses: [200, 500],
    evidenceKeywords: ["uid=", "gid=", "www-data", "root:", "command injection", "ssti", "7*7", "49", "rce", "whoami", "etc/passwd"],
    requiresSignedProof: true,
    cryptoMode: "none",
    weightPct: 9.0,
    xpReward: 550,
    summary: "User-controlled data is interpreted by an OS shell or template engine, granting arbitrary server-side execution.",
    remediation: "Replace shell commands with safe native APIs, allowlist strict input formats, and sandbox template evaluation.",
    triageUpgradeTip: "Submit non-destructive proof (`id`, `whoami`, or template `7*7 -> 49`) visible in the response body.",
    escalationTarget: "Confirmed P1-Critical ceiling.",
  },
  {
    id: "HPV-004",
    title: "Server-Side Request Forgery (SSRF) to Internal Metadata / Service",
    severity: "P1",
    cvssScore: 9.1,
    category: "Injection / Critical",
    cwe: ["CWE-918"],
    owasp: "A10:2021 – Server-Side Request Forgery",
    endpointPatterns: ["/api/fetch", "/api/proxy", "/api/webhook", "/api/import", "/api/avatar", "/api/url", "/fetch", "/proxy"],
    httpMethods: ["POST", "GET"],
    expectedStatuses: [200, 302, 500],
    evidenceKeywords: ["169.254.169.254", "127.0.0.1", "localhost", "metadata", "iam", "ssrf", "internal", "ami-id", "loopback"],
    requiresSignedProof: true,
    cryptoMode: "none",
    weightPct: 9.0,
    xpReward: 500,
    summary: "Backend fetches attacker-controlled URLs without destination filtering, exposing internal services or cloud metadata.",
    remediation: "Enforce strict egress allowlists, resolve and block RFC1918/loopback/link-local ranges, and require IMDSv2 hop-limit 1.",
    triageUpgradeTip: "Demonstrate internal service or metadata read rather than an external DNS ping alone.",
    escalationTarget: "Confirmed P1-Critical ceiling.",
  },

  // ── P2-High (5 × 5.6% = 28.0%) ─────────────────────────────────────────
  {
    id: "HPV-005",
    title: "IDOR / BOLA — Cross-Account Object Access (id=2 → id=3)",
    severity: "P2",
    cvssScore: 8.1,
    category: "API / IDOR",
    cwe: ["CWE-639"],
    owasp: "A01:2021 – Broken Access Control",
    endpointPatterns: ["/api/users/", "/api/orders/", "/api/invoices/", "/api/profile/", "/api/records/", "/api/account/", "/orders/", "/profile"],
    httpMethods: ["GET", "PUT", "PATCH", "DELETE"],
    expectedStatuses: [200, 204],
    evidenceKeywords: ["idor", "bola", "id=2", "id=3", "other user", "email", "invoice", "user_id", "account", "unauthorized"],
    requiresSignedProof: true,
    recommendsBeforeAfter: true,
    cryptoMode: "none",
    weightPct: 5.6,
    xpReward: 340,
    summary: "Mutating an object identifier (`id=2` -> `id=3`) exposes or alters another user's private record due to missing ownership checks.",
    remediation: "Bind every data query to the authenticated session user ID server-side and adopt unguessable UUIDs as defense-in-depth.",
    triageUpgradeTip: "Upload a Before/After 2nd screenshot comparing your own object vs the other user's object. Mutating billing/admin fields upgrades to P1-Critical.",
    escalationTarget: "Cross-account write/takeover -> P1-Critical.",
  },
  {
    id: "HPV-006",
    title: "Privilege Escalation / Role Tampering (user → admin)",
    severity: "P2",
    cvssScore: 8.8,
    category: "Auth & Roles",
    cwe: ["CWE-269", "CWE-285", "CWE-862"],
    owasp: "A01:2021 – Broken Access Control",
    endpointPatterns: ["/api/admin", "/admin/", "/api/manage", "/api/users/role", "/api/profile", "/api/settings", "/api/export"],
    httpMethods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    expectedStatuses: [200, 201, 204],
    evidenceKeywords: ["role", "admin", "privesc", "privilege", "isadmin", "user->admin", "bfla", "forbidden bypassed", "tamper", "mass assignment"],
    requiresSignedProof: true,
    recommendsBeforeAfter: true,
    cryptoMode: "none",
    weightPct: 5.6,
    xpReward: 360,
    summary: "Tampering request/JSON role parameters or calling privileged routes directly elevates a standard user into administrative access.",
    remediation: "Allowlist writable fields explicitly (block mass assignment), enforce deny-by-default RBAC middleware, and never trust client-supplied roles.",
    triageUpgradeTip: "Attach Before (standard `role: user`) and After (`role: admin` response) captures; add `X-HP-Hunter` proof token when live hook is active.",
    escalationTarget: "Tenant-wide credential reset or destructive admin execution -> P1-Critical.",
  },
  {
    id: "HPV-007",
    title: "Obfuscated JS / Derived Key / Multi-Layer Payload Reversing",
    severity: "P2",
    cvssScore: 7.5,
    category: "Payload & Crypto",
    cwe: ["CWE-326", "CWE-330", "CWE-602"],
    owasp: "A02:2021 – Cryptographic Failures",
    endpointPatterns: ["/api/crypto", "/api/token", "/api/coupon", "/api/invite", "/api/reset", "/assets/", "/app.js", "/api/decode"],
    httpMethods: ["GET", "POST"],
    expectedStatuses: [200],
    evidenceKeywords: ["obfuscat", "derived", "pbkdf2", "hkdf", "multi-layer", "xor", "salt", "iterations", "deobfuscat", "reversed"],
    requiresSignedProof: true,
    cryptoMode: "derived_obfuscated",
    weightPct: 5.6,
    xpReward: 340,
    summary: "Security-sensitive API payloads rely on obfuscated client JS, weak key derivation, or multi-layer reversible wrapping exposed in the browser.",
    remediation: "Move sensitive signing/encryption strictly server-side using CSPRNG high-entropy keys stored in KMS/HSM.",
    triageUpgradeTip: "Verify the derivation inputs, salt/nonce, and decrypted output in the Payload & Crypto panel. Chaining into forged auth upgrades to P1-Critical.",
    escalationTarget: "Cross-user payload forgery -> P1-Critical (HPV-002).",
  },
  {
    id: "HPV-008",
    title: "Stored Cross-Site Scripting (XSS)",
    severity: "P2",
    cvssScore: 7.8,
    category: "Injection / Critical",
    cwe: ["CWE-79"],
    owasp: "A03:2021 – Injection",
    endpointPatterns: ["/comments", "/reviews", "/profile", "/bio", "/posts", "/feedback", "/api/comments", "/api/profile"],
    httpMethods: ["POST", "PUT", "GET"],
    expectedStatuses: [200, 201],
    evidenceKeywords: ["<script", "onerror=", "onload=", "svg", "stored xss", "alert(", "document.cookie", "persistent", "innerhtml"],
    requiresSignedProof: true,
    recommendsBeforeAfter: true,
    cryptoMode: "none",
    weightPct: 5.6,
    xpReward: 320,
    summary: "Script payloads persist server-side and render unescaped inside other users' browsers.",
    remediation: "Apply context-aware output encoding, sanitize permitted HTML strictly, and enforce a nonce-based Content-Security-Policy.",
    triageUpgradeTip: "Show persistence after page reload. Admin-context execution chains upgrade toward P1-Critical.",
    escalationTarget: "Admin session hijack chain -> P1-Critical.",
  },
  {
    id: "HPV-009",
    title: "JWT alg:none / Weak Secret Forgery",
    severity: "P2",
    cvssScore: 8.2,
    category: "Auth & Roles",
    cwe: ["CWE-347", "CWE-287"],
    owasp: "A07:2021 – Identification and Authentication Failures",
    endpointPatterns: ["/api/auth", "/api/me", "/api/admin", "/api/token", "/api/session", "/dashboard"],
    httpMethods: ["GET", "POST"],
    expectedStatuses: [200, 401, 403],
    evidenceKeywords: ["jwt", "eyj", "alg", "none", "hs256", "forged", "bearer", "signature", "weak secret"],
    requiresSignedProof: true,
    cryptoMode: "hybrid_rsa_hmac",
    weightPct: 5.6,
    xpReward: 340,
    summary: "Server accepts unsigned `alg: none` JWTs or signs tokens with a weak brute-forceable HMAC secret.",
    remediation: "Enforce explicit algorithm allowlists (`RS256`/`ES256`), reject unsigned tokens, and rotate to >=256-bit CSPRNG secrets.",
    triageUpgradeTip: "Paste the forged JWT into the Payload & Crypto verifier for deterministic header/signature math validation.",
    escalationTarget: "Forged admin JWT accessing critical mutations -> P1-Critical.",
  },

  // ── P3-Medium (6 × 3.5% = 21.0%) ───────────────────────────────────────
  {
    id: "HPV-010",
    title: "Hardcoded AES-CBC / AES-ECB Key & IV Discovery (CryptoJS / SubtleCrypto)",
    severity: "P3",
    cvssScore: 6.5,
    category: "Payload & Crypto",
    cwe: ["CWE-321", "CWE-327", "CWE-329"],
    owasp: "A02:2021 – Cryptographic Failures",
    endpointPatterns: ["/api/crypto", "/api/encrypt", "/api/decrypt", "/assets/", "/static/", "/bundle", "/app.js", "/api/payload"],
    httpMethods: ["GET", "POST"],
    expectedStatuses: [200],
    evidenceKeywords: ["aes", "ecb", "cbc", "cryptojs", "subtlecrypto", "static iv", "hardcoded", "ciphertext", "decrypt", "key=", "iv="],
    cryptoMode: "aes_static",
    weightPct: 3.5,
    xpReward: 220,
    summary: "Client JavaScript exposes hardcoded AES-CBC/ECB keys or static IVs discoverable via DevTools breakpoints, breaking confidentiality.",
    remediation: "Use AES-256-GCM with fresh per-message nonces and server-managed KMS keys; never embed symmetric secrets in frontend bundles.",
    triageUpgradeTip: "Test your key, IV, and ciphertext in the Payload & Crypto verifier. If reversing it leads to multi-layer token forgery or role escalation, upgrade to P2/P1.",
    escalationTarget: "Chained obfuscated key derivation -> P2-High (HPV-007).",
  },
  {
    id: "HPV-011",
    title: "Reflected Cross-Site Scripting (XSS)",
    severity: "P3",
    cvssScore: 6.1,
    category: "Injection / Critical",
    cwe: ["CWE-79"],
    owasp: "A03:2021 – Injection",
    endpointPatterns: ["/search", "/q=", "/error", "/callback", "/results", "/filter", "/lookup"],
    httpMethods: ["GET"],
    expectedStatuses: [200],
    evidenceKeywords: ["<script", "<svg", "onerror=", "reflected", "alert(", "xss", "query parameter"],
    cryptoMode: "none",
    weightPct: 3.5,
    xpReward: 190,
    summary: "Untrusted query parameter input reflects unescaped inside the HTML response.",
    remediation: "Contextually encode echoed parameters and deploy a strict CSP.",
    triageUpgradeTip: "Check if the sink persists across reloads -> upgrades to P2-High Stored XSS (HPV-008).",
    escalationTarget: "Persistence -> P2-High (HPV-008).",
  },
  {
    id: "HPV-012",
    title: "Cross-Site Request Forgery (CSRF) on State-Changing Action",
    severity: "P3",
    cvssScore: 6.3,
    category: "Auth & Roles",
    cwe: ["CWE-352"],
    owasp: "A01:2021 – Broken Access Control",
    endpointPatterns: ["/api/email", "/api/password", "/api/profile", "/api/transfer", "/api/settings", "/account/update"],
    httpMethods: ["POST", "PUT", "PATCH", "DELETE"],
    expectedStatuses: [200, 204, 302],
    evidenceKeywords: ["csrf", "origin", "samesite", "no token", "state change", "forged request", "cross-site"],
    cryptoMode: "none",
    weightPct: 3.5,
    xpReward: 190,
    summary: "State-changing endpoints accept cross-origin requests lacking CSRF token verification, Origin checks, or SameSite cookie protection.",
    remediation: "Enforce per-session anti-CSRF tokens, validate Origin/Referer strictly, and apply `SameSite=Lax`/`Strict`.",
    triageUpgradeTip: "Chaining CSRF onto email/password update demonstrates account takeover impact (P2-High).",
    escalationTarget: "Email/password ATO chain -> P2-High.",
  },
  {
    id: "HPV-013",
    title: "OTP / Password Reset Brute-Force Rate-Limit Bypass",
    severity: "P3",
    cvssScore: 6.4,
    category: "Auth & Roles",
    cwe: ["CWE-307", "CWE-799"],
    owasp: "A07:2021 – Identification and Authentication Failures",
    endpointPatterns: ["/api/otp", "/verify", "/forgot", "/reset", "/api/auth/login", "/login"],
    httpMethods: ["POST"],
    expectedStatuses: [200, 400, 401, 429],
    evidenceKeywords: ["rate limit", "brute", "otp", "x-forwarded-for", "attempts", "lockout", "bypass", "unlimited"],
    cryptoMode: "none",
    weightPct: 3.5,
    xpReward: 200,
    summary: "Authentication or OTP verification lacks strict throttling or trusts spoofable forwarding headers.",
    remediation: "Rate-limit monotonically per account and trusted client IP with short OTP expirations and lockout backoffs.",
    triageUpgradeTip: "Include consecutive attempts or header-rotation deltas showing lockout bypass.",
    escalationTarget: "Account takeover via OTP exhaustion -> P2-High.",
  },
  {
    id: "HPV-014",
    title: "Permissive CORS Origin Reflection with Credentials",
    severity: "P3",
    cvssScore: 5.8,
    category: "Headers & Hardening",
    cwe: ["CWE-942"],
    owasp: "A05:2021 – Security Misconfiguration",
    endpointPatterns: ["/api/", "/graphql", "/auth", "/account", "/user"],
    httpMethods: ["GET", "OPTIONS", "POST"],
    expectedStatuses: [200, 204],
    evidenceKeywords: ["access-control-allow-origin", "access-control-allow-credentials", "cors", "evil", "null", "reflect"],
    requiresCompleteHeaderBlock: true,
    cryptoMode: "none",
    weightPct: 3.5,
    xpReward: 185,
    summary: "Server reflects untrusted `Origin` headers (or `null`) together with `Access-Control-Allow-Credentials: true`.",
    remediation: "Compare `Origin` against an exact static allowlist; never pair reflected or wildcard origins with credentialed responses.",
    triageUpgradeTip: "Show an authenticated endpoint returning sensitive data under an attacker-controlled Origin to escalate toward P2-High.",
    escalationTarget: "Cross-origin PII/token theft -> P2-High.",
  },
  {
    id: "HPV-015",
    title: "Sensitive File / Backup / Config Disclosure (.env, .git, .bak)",
    severity: "P3",
    cvssScore: 6.5,
    category: "Disclosure",
    cwe: ["CWE-538", "CWE-200"],
    owasp: "A05:2021 – Security Misconfiguration",
    endpointPatterns: ["/.env", "/.git", "/backup", ".bak", ".sql", ".zip", "/config.json", "/package.json"],
    httpMethods: ["GET"],
    expectedStatuses: [200],
    evidenceKeywords: ["db_password", "secret", "api_key", "aws_access", "ref: refs/heads", "[core]", ".env", "backup", "private_key"],
    cryptoMode: "none",
    weightPct: 3.5,
    xpReward: 200,
    summary: "Environment files, repository metadata, or backup archives are downloadable directly over HTTP.",
    remediation: "Block dotfiles at the proxy/edge, keep secrets outside web roots, and rotate exposed keys immediately.",
    triageUpgradeTip: "Live credentials found inside a disclosed file elevate directly to P2/P1.",
    escalationTarget: "Valid DB/cloud/signing credentials -> P1-Critical.",
  },

  // ── P4-Low (6 × 1.5% = 9.0%) ───────────────────────────────────────────
  {
    id: "HPV-016",
    title: "Base64 / Hex / URL-Encoding Trap (\"encoding != encryption\")",
    severity: "P4",
    cvssScore: 3.7,
    category: "Payload & Crypto",
    cwe: ["CWE-311", "CWE-602"],
    owasp: "A02:2021 – Cryptographic Failures",
    endpointPatterns: ["/api/", "/cookie", "/token", "/decode", "/session", "/preferences", "/cart"],
    httpMethods: ["GET", "POST", "PUT"],
    expectedStatuses: [200, 302],
    evidenceKeywords: ["base64", "hex", "url-encod", "urlencode", "percent", "encoded", "encoding", "cookie", "decoded", "tamper"],
    cryptoMode: "encoding",
    weightPct: 1.5,
    xpReward: 95,
    summary: "Parameters or cookies rely solely on reversible Base64, Hex, or URL encoding rather than encryption or integrity signing.",
    remediation: "Remember encoding != encryption: replace client-readable encoded state with opaque server sessions or authenticated encryption (AEAD/HMAC).",
    triageUpgradeTip: "Paste the encoded value in the Payload & Crypto verifier. If tampering decoded `role` or `id` alters server privileges, re-submit under HPV-005/HPV-006 for an upgrade to P2-High!",
    escalationTarget: "Accepted tampered `role`/`id` -> P2-High.",
  },
  {
    id: "HPV-017",
    title: "Missing Content-Security-Policy (CSP) Header",
    severity: "P4",
    cvssScore: 3.5,
    category: "Headers & Hardening",
    cwe: ["CWE-693"],
    owasp: "A05:2021 – Security Misconfiguration",
    endpointPatterns: ["/", "/login", "/dashboard", "/account", "/search"],
    httpMethods: ["GET", "HEAD"],
    expectedStatuses: [200, 301, 302],
    evidenceKeywords: ["content-security-policy", "missing csp", "no csp", "csp"],
    headerAlreadySetRegex: "content-security-policy\\s*:\\s*(?!\\s*$)[^\\n]{6,}",
    requiresCompleteHeaderBlock: true,
    cryptoMode: "none",
    weightPct: 1.5,
    xpReward: 85,
    summary: "Responses omit a `Content-Security-Policy` header, weakening browser defense-in-depth against XSS and data injection.",
    remediation: "Deploy a strict nonce-based CSP restricting `default-src`, `script-src`, `object-src 'none'`, and `frame-ancestors 'none'`.",
    triageUpgradeTip: "Pairing missing CSP with executable XSS upgrades severity to P3 (Reflected) or P2 (Stored).",
    escalationTarget: "Working XSS exploit -> P3/P2.",
  },
  {
    id: "HPV-018",
    title: "Missing Strict-Transport-Security (HSTS) Header",
    severity: "P4",
    cvssScore: 3.4,
    category: "Headers & Hardening",
    cwe: ["CWE-319", "CWE-523"],
    owasp: "A05:2021 – Security Misconfiguration",
    endpointPatterns: ["/", "/login", "/dashboard", "/api/"],
    httpMethods: ["GET", "HEAD"],
    expectedStatuses: [200, 301, 302],
    evidenceKeywords: ["strict-transport-security", "missing hsts", "no hsts", "hsts"],
    headerAlreadySetRegex: "strict-transport-security\\s*:\\s*max-age\\s*=\\s*[1-9]",
    requiresCompleteHeaderBlock: true,
    cryptoMode: "none",
    weightPct: 1.5,
    xpReward: 80,
    summary: "HTTPS responses omit `Strict-Transport-Security`, allowing downgrade or SSL-stripping risk on first contact.",
    remediation: "Send `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` over HTTPS.",
    triageUpgradeTip: "Always upload the FULL header block ending with `Content-Type`/`Content-Length`/body start so completeness checks pass.",
  },
  {
    id: "HPV-019",
    title: "Missing X-Frame-Options / Clickjacking Protection",
    severity: "P4",
    cvssScore: 3.6,
    category: "Headers & Hardening",
    cwe: ["CWE-1021"],
    owasp: "A05:2021 – Security Misconfiguration",
    endpointPatterns: ["/", "/login", "/dashboard", "/account", "/settings"],
    httpMethods: ["GET", "HEAD"],
    expectedStatuses: [200],
    evidenceKeywords: ["x-frame-options", "frame-ancestors", "clickjack", "iframe"],
    headerAlreadySetRegex: "(x-frame-options\\s*:\\s*(deny|sameorigin)|frame-ancestors\\s+[^;\\n]+)",
    requiresCompleteHeaderBlock: true,
    cryptoMode: "none",
    weightPct: 1.5,
    xpReward: 85,
    summary: "Authenticated pages lack `X-Frame-Options` and CSP `frame-ancestors`, permitting malicious iframe overlay (clickjacking).",
    remediation: "Add `X-Frame-Options: DENY` and CSP `frame-ancestors 'none'` on sensitive views.",
    triageUpgradeTip: "Demonstrating clickjacking over a state-changing button raises severity toward P3-Medium.",
    escalationTarget: "Working clickjacking PoC on account mutation -> P3-Medium.",
  },
  {
    id: "HPV-020",
    title: "Open Redirect on Login / Callback Parameter",
    severity: "P4",
    cvssScore: 3.9,
    category: "API / IDOR",
    cwe: ["CWE-601"],
    owasp: "A01:2021 – Broken Access Control",
    endpointPatterns: ["/redirect", "/next=", "/return", "/callback", "/goto", "/url=", "/login"],
    httpMethods: ["GET"],
    expectedStatuses: [301, 302, 307, 308, 200],
    evidenceKeywords: ["location:", "redirect", "evil", "example.com", "302 found", "open redirect", "next="],
    cryptoMode: "none",
    weightPct: 1.5,
    xpReward: 90,
    summary: "Unvalidated redirect parameters bounce visitors off `hpvuln.in` to arbitrary external domains.",
    remediation: "Permit only relative same-origin paths or verify redirect hosts against a static allowlist.",
    triageUpgradeTip: "Chaining open redirect into OAuth token/code theft upgrades to P2-High.",
    escalationTarget: "OAuth code theft chain -> P2-High.",
  },
  {
    id: "HPV-021",
    title: "Username / Email Enumeration via Response Delta",
    severity: "P4",
    cvssScore: 3.7,
    category: "Auth & Roles",
    cwe: ["CWE-204"],
    owasp: "A07:2021 – Identification and Authentication Failures",
    endpointPatterns: ["/login", "/forgot", "/reset", "/register", "/api/auth", "/api/check-user"],
    httpMethods: ["POST", "GET"],
    expectedStatuses: [200, 400, 401, 404, 409],
    evidenceKeywords: ["user not found", "email already", "invalid password", "enumeration", "does not exist", "different message"],
    cryptoMode: "none",
    weightPct: 1.5,
    xpReward: 85,
    summary: "Auth responses leak whether an account exists via distinct status codes, text messages, or timing.",
    remediation: "Return uniform generic responses and constant-time handling for valid and invalid accounts.",
    triageUpgradeTip: "Combine with missing rate limits (HPV-013) to prove automated credential-stuffing impact.",
  },

  // ── P5-Info (6 × 1.0% = 6.0%) ──────────────────────────────────────────
  {
    id: "HPV-022",
    title: "Missing X-Content-Type-Options: nosniff Header",
    severity: "P5",
    cvssScore: 0.0,
    category: "Headers & Hardening",
    cwe: ["CWE-16"],
    owasp: "A05:2021 – Security Misconfiguration",
    endpointPatterns: ["/", "/api/", "/login", "/static/"],
    httpMethods: ["GET", "HEAD"],
    expectedStatuses: [200, 301, 302],
    evidenceKeywords: ["x-content-type-options", "nosniff", "mime sniffing"],
    headerAlreadySetRegex: "x-content-type-options\\s*:\\s*nosniff",
    requiresCompleteHeaderBlock: true,
    cryptoMode: "none",
    weightPct: 1.0,
    xpReward: 40,
    summary: "Responses omit `X-Content-Type-Options: nosniff`, allowing browsers to MIME-sniff ambiguous responses.",
    remediation: "Set `X-Content-Type-Options: nosniff` across all HTML, JSON, and static asset responses.",
    triageUpgradeTip: "Show user-uploaded script execution via MIME confusion to escalate impact.",
  },
  {
    id: "HPV-023",
    title: "Missing Referrer-Policy Header",
    severity: "P5",
    cvssScore: 0.0,
    category: "Headers & Hardening",
    cwe: ["CWE-200"],
    owasp: "A05:2021 – Security Misconfiguration",
    endpointPatterns: ["/", "/login", "/dashboard", "/reset"],
    httpMethods: ["GET", "HEAD"],
    expectedStatuses: [200],
    evidenceKeywords: ["referrer-policy", "missing referrer", "referer"],
    headerAlreadySetRegex: "referrer-policy\\s*:\\s*[a-z-]+",
    requiresCompleteHeaderBlock: true,
    cryptoMode: "none",
    weightPct: 1.0,
    xpReward: 35,
    summary: "Responses omit `Referrer-Policy`, risking leakage of sensitive URL tokens to third-party links.",
    remediation: "Set `Referrer-Policy: strict-origin-when-cross-origin` (or `no-referrer` on token URLs).",
    triageUpgradeTip: "Password reset tokens leaking via third-party `Referer` elevate to P3-Medium.",
  },
  {
    id: "HPV-024",
    title: "Missing Cookie Hardening Flags (HttpOnly / Secure / SameSite)",
    severity: "P5",
    cvssScore: 0.0,
    category: "Headers & Hardening",
    cwe: ["CWE-614", "CWE-1004"],
    owasp: "A05:2021 – Security Misconfiguration",
    endpointPatterns: ["/", "/login", "/api/auth", "/dashboard", "/session"],
    httpMethods: ["GET", "POST"],
    expectedStatuses: [200, 302],
    evidenceKeywords: ["set-cookie", "httponly", "samesite", "secure", "cookie flag", "sessionid"],
    headerAlreadySetRegex: "set-cookie\\s*:[^\\n]*httponly[^\\n]*secure[^\\n]*samesite",
    requiresCompleteHeaderBlock: true,
    cryptoMode: "none",
    weightPct: 1.0,
    xpReward: 45,
    summary: "Session cookies lack one or more of `HttpOnly`, `Secure`, or `SameSite` hardening attributes.",
    remediation: "Issue session cookies strictly with `HttpOnly; Secure; SameSite=Lax` (or `Strict`).",
    triageUpgradeTip: "Combine missing `HttpOnly` with XSS (HPV-008/011) or missing `SameSite` with CSRF (HPV-012).",
  },
  {
    id: "HPV-025",
    title: "Server / X-Powered-By Version Disclosure",
    severity: "P5",
    cvssScore: 0.0,
    category: "Disclosure",
    cwe: ["CWE-200"],
    owasp: "A05:2021 – Security Misconfiguration",
    endpointPatterns: ["/", "/api/", "/headers", "/health", "/version"],
    httpMethods: ["GET", "HEAD"],
    expectedStatuses: [200, 301, 302, 404],
    evidenceKeywords: ["server:", "x-powered-by", "nginx/", "apache/", "express", "php/", "next.js", "version"],
    requiresCompleteHeaderBlock: true,
    cryptoMode: "none",
    weightPct: 1.0,
    xpReward: 40,
    summary: "HTTP banners leak exact server or runtime version numbers aiding targeted reconnaissance.",
    remediation: "Remove `X-Powered-By` and strip version tokens from `Server` response headers.",
    triageUpgradeTip: "Always confirm a specific version number is leaked (generic `Server: nginx` alone with no version is not reportable).",
    escalationTarget: "Confirmed exploitable CVE against the exact disclosed version -> P2/P1.",
  },
  {
    id: "HPV-026",
    title: "Outdated JavaScript Library Exposure",
    severity: "P5",
    cvssScore: 0.0,
    category: "Disclosure",
    cwe: ["CWE-1104"],
    owasp: "A06:2021 – Vulnerable and Outdated Components",
    endpointPatterns: ["/js/", "/static/", "/assets/", "/vendor/", "/lib/", "/jquery", "/bootstrap", "/"],
    httpMethods: ["GET"],
    expectedStatuses: [200],
    evidenceKeywords: ["jquery", "bootstrap", "lodash", "moment", "angular", "outdated", "vulnerable version", "eol", "cve-"],
    cryptoMode: "none",
    weightPct: 1.0,
    xpReward: 40,
    summary: "Frontend bundles serve outdated third-party JavaScript libraries with publicly known CVEs.",
    remediation: "Audit frontend dependencies (`npm audit`/SCA) and upgrade to maintained patched releases.",
    triageUpgradeTip: "Demonstrating a live prototype pollution or DOM XSS gadget raises severity to P3/P2.",
  },
  {
    id: "HPV-027",
    title: "Exposed API Docs, robots.txt Hints, or Verbose Error / Directory Listing",
    severity: "P5",
    cvssScore: 0.0,
    category: "Disclosure",
    cwe: ["CWE-200", "CWE-209", "CWE-548"],
    owasp: "A05:2021 – Security Misconfiguration",
    endpointPatterns: ["/swagger", "/openapi", "/api-docs", "/graphql", "/robots.txt", "/sitemap.xml", "/uploads/", "/debug", "/error"],
    httpMethods: ["GET"],
    expectedStatuses: [200, 500],
    evidenceKeywords: ["openapi", "swagger", "__schema", "disallow:", "robots.txt", "index of /", "traceback", "stack trace", "node_modules"],
    cryptoMode: "none",
    weightPct: 1.0,
    xpReward: 45,
    summary: "Exposed OpenAPI/GraphQL schemas, verbose debug traces, `robots.txt` paths, or auto-indexed directories reveal internal surface area.",
    remediation: "Restrict docs/introspection to internal environments, disable debug traces and directory listing, and enforce auth on every listed route.",
    triageUpgradeTip: "Test discovered endpoints for IDOR (HPV-005) or role bypass (HPV-006) to unlock P2-High findings!",
  },
];

// Verify exact sum = 100.0% at module load
export const HPVULN_TOTAL_WEIGHT = Number(
  HPVULN_REGISTRY.reduce((sum, item) => sum + item.weightPct, 0).toFixed(4)
);

export const HPVULN_BY_ID = new Map<string, HpVulnEntry>(
  HPVULN_REGISTRY.map((v) => [v.id, v])
);

export function getHpVulnById(id: string | null | undefined): HpVulnEntry | undefined {
  if (!id) return undefined;
  return HPVULN_BY_ID.get(id.toUpperCase());
}

export function getPublicScopeCatalog() {
  return HPVULN_REGISTRY.map((v) => ({
    id: v.id,
    title: v.title,
    severity: v.severity,
    severityLabel: HP_SEVERITY_META[v.severity].label,
    cvssScore: v.cvssScore,
    category: v.category,
    cwe: v.cwe,
    owasp: v.owasp,
    cryptoMode: v.cryptoMode,
    requiresSignedProof: Boolean(v.requiresSignedProof),
    recommendsBeforeAfter: Boolean(v.recommendsBeforeAfter),
    weightPct: v.weightPct,
    xpReward: v.xpReward,
    httpMethods: v.httpMethods,
  }));
}

export function getPeerMotivation(foundCount: number, protectionPct = 0): string {
  if (foundCount >= HPVULN_REGISTRY.length || protectionPct >= 100) {
    return "100% Protected! Incredible end-to-end VAPT work on hpvuln.in — every canonical flaw is virtually hardened on your account.";
  }
  if (foundCount === 0) {
    return "Ready to begin — start with response headers or recon, you can find more and more, try your best buddy!";
  }
  if (protectionPct < 35) {
    return "Great start — you can find more and more, try your best buddy!";
  }
  if (protectionPct < 75) {
    return "Strong momentum! Keep pushing for higher-impact P2/P1 bugs — you can find more and more, try your best buddy!";
  }
  return "Almost at 100% Protected! Finish the remaining high-value findings, buddy!";
}

/**
 * Generates concise, accurate official Impact text tailored to each confirmed HPV-xxx entry.
 * Shown ONLY after a submission is confirmed ("Success") — never exposed beforehand.
 */
export function getOfficialImpact(entry: HpVulnEntry): string {
  const sevScale =
    entry.severity === "P1"
      ? "Critical business risk (immediate exploitation potential)."
      : entry.severity === "P2"
        ? "High security risk (direct account/data compromise or privilege bypass)."
        : entry.severity === "P3"
          ? "Medium security risk (meaningful exploitation under realistic conditions)."
          : entry.severity === "P4"
            ? "Low security risk (weakens defense-in-depth or enables targeted chaining)."
            : "Informational risk (reconnaissance signal useful to attackers).";

  const catImpactMap: Record<HpCategory, string> = {
    "Injection / Critical":
      "Attackers can manipulate backend interpreters, execute unauthorized queries/commands, bypass authentication, or access sensitive server-side resources.",
    "API / IDOR":
      "Attackers can tamper with object identifiers or API parameters to read, modify, or delete records belonging to other users without authorization.",
    "Auth & Roles":
      "Attackers can bypass authentication/session controls or escalate privileges from a standard user role to elevated/administrative functionality.",
    "Payload & Crypto":
      "Weak encoding, exposed keys, or flawed cryptographic verification lets attackers inspect, decrypt, replay, or forge protected client/server payloads.",
    "Headers & Hardening":
      "Missing or weak HTTP security headers/cookie flags expose browsers and users to framing, XSS amplification, MIME-sniffing, downgrade, or session hijacking risks.",
    "Disclosure":
      "Exposed banners, stack traces, library versions, or internal metadata help attackers fingerprint the technology stack and target known CVEs.",
  };

  return `${catImpactMap[entry.category]} Severity rating: ${HP_SEVERITY_META[entry.severity].label} (CVSS ${entry.cvssScore.toFixed(1)}) — ${sevScale}`;
}

export function getOfficialVulnGuidance(entry: HpVulnEntry) {
  return {
    vulnId: entry.id,
    title: entry.title,
    severity: entry.severity,
    severityLabel: HP_SEVERITY_META[entry.severity].label,
    category: entry.category,
    cvssScore: entry.cvssScore,
    cwe: entry.cwe,
    owasp: entry.owasp,
    about: entry.summary,
    impact: getOfficialImpact(entry),
    remediation: entry.remediation,
    triageUpgradeTip: entry.triageUpgradeTip,
    escalationTarget: entry.escalationTarget ?? null,
  };
}
