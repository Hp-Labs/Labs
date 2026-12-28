/**
 * db.ts  Production-grade SQLite database layer for HPLabs
 *
 * Uses better-sqlite3 for:
 *  - Synchronous, serialized writes (no TOCTOU race conditions)
 *  - WAL mode for concurrent reads with a single writer
 *  - Foreign key enforcement
 *  - Atomic transactions
 *
 * All tables are created idempotently on first import.
 * Data file: data/hplabs.db
 */

import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const DB_PATH = process.env.VERCEL ? "/tmp/hplabs.db" : path.join(process.cwd(), "data", "hplabs.db");

// Ensure the data directory exists
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

// Singleton database instance
let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (_db) return _db;
  _db = new Database(DB_PATH);

  // Performance + safety pragmas
  _db.pragma("journal_mode = WAL");
  _db.pragma("foreign_keys = ON");
  _db.pragma("synchronous = NORMAL");
  _db.pragma("cache_size = -16000"); // 16MB cache

  runMigrations(_db);
  return _db;
}

// Export a convenience accessor
export const db = new Proxy({} as Database.Database, {
  get(_target, prop) {
    return (getDb() as any)[prop];
  },
});

//  Schema migrations 

function runMigrations(db: Database.Database) {
  db.exec(`
    --  Users 
    CREATE TABLE IF NOT EXISTS users (
      id              TEXT PRIMARY KEY,
      username        TEXT UNIQUE NOT NULL,
      email           TEXT UNIQUE NOT NULL,
      phone           TEXT,
      password_hash   TEXT NOT NULL DEFAULT '',
      password_salt   TEXT NOT NULL DEFAULT '',
      role            TEXT NOT NULL DEFAULT 'user',
      is_admin        INTEGER NOT NULL DEFAULT 0,
      xp              INTEGER NOT NULL DEFAULT 0,
      premium_until   INTEGER,
      plan            TEXT NOT NULL DEFAULT 'FREE',
      email_verified  INTEGER NOT NULL DEFAULT 0,
      suspended       INTEGER NOT NULL DEFAULT 0,
      mfa_enabled     INTEGER NOT NULL DEFAULT 0,
      mfa_secret      TEXT,
      created_at      INTEGER NOT NULL,
      updated_at      INTEGER NOT NULL
    );

    --  Payments 
    CREATE TABLE IF NOT EXISTS payments (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount          INTEGER NOT NULL,
      currency        TEXT NOT NULL,
      status          TEXT NOT NULL,
      plan_id         TEXT NOT NULL,
      created_at      INTEGER NOT NULL
    );

    --  Webhook Idempotency 
        --  Notifications
    CREATE TABLE IF NOT EXISTS notifications (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title           TEXT NOT NULL,
      message         TEXT NOT NULL,
      read            INTEGER NOT NULL DEFAULT 0,
      created_at      INTEGER NOT NULL
    );

      --  Webhook Idempotency 
      CREATE TABLE IF NOT EXISTS webhook_idempotency (
        event_id        TEXT PRIMARY KEY,
        processed_at    INTEGER NOT NULL
      );

      -- OTP Store
      CREATE TABLE IF NOT EXISTS otp_store (
        identifier      TEXT PRIMARY KEY,
        email_otp       TEXT NOT NULL,
        phone_otp       TEXT NOT NULL,
        phone           TEXT NOT NULL,
        created_at      INTEGER NOT NULL,
        expires_at      INTEGER NOT NULL,
        attempts        INTEGER NOT NULL DEFAULT 0,
        lockout_until   INTEGER
      );

      -- Rate Limits
      CREATE TABLE IF NOT EXISTS rate_limits (
        id              TEXT PRIMARY KEY,
        points          INTEGER NOT NULL DEFAULT 0,
        reset_at        INTEGER NOT NULL
      );

    --  Lab completions 
    CREATE TABLE IF NOT EXISTS lab_completions (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lab_id          TEXT NOT NULL,
      completed_at    INTEGER NOT NULL,
      xp_awarded      INTEGER NOT NULL DEFAULT 0,
      UNIQUE(user_id, lab_id)
    );
    CREATE INDEX IF NOT EXISTS idx_lab_completions_user ON lab_completions(user_id);

    --  Auth sessions 
    CREATE TABLE IF NOT EXISTS auth_sessions (
      session_id    TEXT PRIMARY KEY,
      user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_json     TEXT NOT NULL,
      created_at    INTEGER NOT NULL,
      expires_at    INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);

    --  Lab sessions 
    CREATE TABLE IF NOT EXISTS lab_sessions (
      lab_session_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      lab_id TEXT NOT NULL,
      auth_session_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      start_time INTEGER NOT NULL,
      activity_score INTEGER NOT NULL DEFAULT 0,
      last_activity INTEGER NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      completed_at INTEGER,
      hints_used TEXT NOT NULL DEFAULT '[]',
      reset_count INTEGER NOT NULL DEFAULT 0,
      target_ip TEXT,
      target_domain TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_lab_sessions_user ON lab_sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_lab_sessions_expires ON lab_sessions(expires_at);

    --  OTP store 
    CREATE TABLE IF NOT EXISTS otp_store (
      identifier      TEXT PRIMARY KEY,
      email_otp       TEXT NOT NULL,
      phone_otp       TEXT NOT NULL,
      phone           TEXT NOT NULL DEFAULT '',
      created_at      INTEGER NOT NULL,
      expires_at      INTEGER NOT NULL,
      attempts        INTEGER NOT NULL DEFAULT 0,
      lockout_until   INTEGER
    );

    --  Support tickets 
    CREATE TABLE IF NOT EXISTS support_tickets (
      ticket_id             TEXT PRIMARY KEY,
      user_id               TEXT NOT NULL,
      name                  TEXT NOT NULL,
      email                 TEXT NOT NULL,
      phone                 TEXT NOT NULL,
      issue_description     TEXT NOT NULL,
      lab_id                TEXT,
      session_id            TEXT,
      error_code            TEXT,
      system_diagnostics    TEXT NOT NULL DEFAULT '{}',
      remediation_attempts  TEXT NOT NULL DEFAULT '[]',
      status                TEXT NOT NULL DEFAULT 'open',
      bot_attempted         INTEGER NOT NULL DEFAULT 0,
      created_at            INTEGER NOT NULL,
      updated_at            INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tickets_user ON support_tickets(user_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_status ON support_tickets(status);

    -- Run migrations for support_tickets if needed
    BEGIN;
    PRAGMA user_version;
    -- Just blindly try adding the column. It will fail safely if it exists.
    -- (Doing it via try-catch in JS is cleaner, but doing it inside initSchema's exec block is hard.
    -- We'll just run it separately below the exec block if needed, but let's try this:)
    -- SQLite doesn't support IF NOT EXISTS for ADD COLUMN natively in this way.
    COMMIT;

    --  Collaboration Batches 
    CREATE TABLE IF NOT EXISTS collaboration_batches (
      id                        TEXT PRIMARY KEY,
      organization              TEXT NOT NULL,
      course_name               TEXT NOT NULL,
      course_duration_months    INTEGER NOT NULL,
      access_duration_months    INTEGER NOT NULL,
      plan                      TEXT NOT NULL,
      activation_method         TEXT NOT NULL,
      imported_by               TEXT NOT NULL,
      created_at                INTEGER NOT NULL
    );

    --  Collaboration Students 
    CREATE TABLE IF NOT EXISTS collaboration_students (
      id                TEXT PRIMARY KEY,
      batch_id          TEXT NOT NULL REFERENCES collaboration_batches(id) ON DELETE CASCADE,
      name              TEXT NOT NULL,
      email             TEXT NOT NULL,
      college           TEXT,
      roll_number       TEXT,
      status            TEXT NOT NULL DEFAULT 'PENDING',
      user_id           TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at        INTEGER NOT NULL,
      activated_at      INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_collab_students_email ON collaboration_students(email);
    CREATE INDEX IF NOT EXISTS idx_collab_students_batch ON collaboration_students(batch_id);

    -- Collaboration Coupons
    CREATE TABLE IF NOT EXISTS collaboration_coupons (
      id                TEXT PRIMARY KEY,
      coupon_hash       TEXT UNIQUE NOT NULL,
      masked_code       TEXT NOT NULL,
      student_id        TEXT NOT NULL REFERENCES collaboration_students(id) ON DELETE CASCADE,
      collaboration_id  TEXT NOT NULL REFERENCES collaboration_batches(id) ON DELETE CASCADE,
      plan              TEXT NOT NULL,
      duration_months   INTEGER NOT NULL,
      status            TEXT NOT NULL DEFAULT 'UNUSED',
      created_at        INTEGER NOT NULL,
      expires_at        INTEGER,
      redeemed_at       INTEGER,
      redeemed_by       TEXT REFERENCES users(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_coupon_hash ON collaboration_coupons(coupon_hash);

    -- Partner Students (B2B Bulk Import)
    CREATE TABLE IF NOT EXISTS partner_students (
      id TEXT PRIMARY KEY,
      student_id TEXT,
      email TEXT NOT NULL UNIQUE,
      course TEXT,
      duration TEXT,
      parsed_course_duration_months INTEGER NOT NULL,
      entitled_premium_months INTEGER NOT NULL,
      matched_rule_id TEXT,
      matched_rule_label TEXT,
      imported_at INTEGER NOT NULL,
      batch TEXT,
      redeemed INTEGER NOT NULL DEFAULT 0,
      redeemed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_partner_students_email ON partner_students(email);

    --  Security events / audit log 
    CREATE TABLE IF NOT EXISTS security_events (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type  TEXT NOT NULL,
      user_id     TEXT,
      ip          TEXT,
      details     TEXT NOT NULL DEFAULT '{}',
      severity    TEXT NOT NULL DEFAULT 'info',
      created_at  INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_security_events_type ON security_events(event_type);
    CREATE INDEX IF NOT EXISTS idx_security_events_user ON security_events(user_id);
    CREATE INDEX IF NOT EXISTS idx_security_events_created ON security_events(created_at);

    --  Vuln pipeline 
    CREATE TABLE IF NOT EXISTS vuln_pipeline (
      id          TEXT PRIMARY KEY,
      stage       TEXT NOT NULL,
      cve_id      TEXT,
      title       TEXT NOT NULL,
      description TEXT,
      severity    TEXT,
      domain      TEXT,
      is_duplicate INTEGER NOT NULL DEFAULT 0,
      lab_spec    TEXT,
      metadata    TEXT NOT NULL DEFAULT '{}',
      created_at  INTEGER NOT NULL,
      updated_at  INTEGER NOT NULL
    );

    --  Entitlements 
    CREATE TABLE IF NOT EXISTS entitlements (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan            TEXT NOT NULL,
      source          TEXT NOT NULL,
      duration_months INTEGER NOT NULL DEFAULT 0,
      activated_at    INTEGER,
      expires_at      INTEGER,
      status          TEXT NOT NULL DEFAULT 'ACTIVE',
      metadata        TEXT NOT NULL DEFAULT '{}',
      created_at      INTEGER NOT NULL,
      updated_at      INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_entitlements_user ON entitlements(user_id);
    CREATE INDEX IF NOT EXISTS idx_entitlements_status ON entitlements(status);

    --  PoC Submissions (Anti-Cheat pHash Store) 
    CREATE TABLE IF NOT EXISTS poc_submissions (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL,
      lab_id          TEXT NOT NULL,
      lab_session_id  TEXT NOT NULL,
      phash           TEXT NOT NULL,
      target_found    INTEGER NOT NULL DEFAULT 0,
      validated       INTEGER NOT NULL DEFAULT 0,
      created_at      INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_poc_lab ON poc_submissions(lab_id);
    CREATE INDEX IF NOT EXISTS idx_poc_user_lab ON poc_submissions(user_id, lab_id);

  `);

  // ── Safe column additions (idempotent ALTER TABLE migrations) ──────────
  // These run on every startup but are safe to repeat — errors are caught.
    // 2. Safe schema updates (adding missing columns to existing tables)
    const safeAlter = (table: string, column: string, def: string) => {
      try {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
      } catch (e: any) {
        // Ignore if column already exists
      }
    };
    
    safeAlter('lab_sessions', 'target_ip', 'TEXT');
    safeAlter('lab_sessions', 'target_domain', 'TEXT');
    safeAlter('users', 'suspended', 'INTEGER NOT NULL DEFAULT 0');
    safeAlter('users', 'plan', "TEXT NOT NULL DEFAULT 'FREE'");
    safeAlter('users', 'email_verified', "INTEGER NOT NULL DEFAULT 0");
    safeAlter('users', 'mfa_enabled', "INTEGER NOT NULL DEFAULT 0");
    safeAlter('users', 'mfa_secret', "TEXT");
    // Collab student anti-abuse lock columns
    safeAlter('collaboration_students', 'locked_email', 'TEXT');
    safeAlter('collaboration_students', 'locked_phone', 'TEXT');
    safeAlter('collaboration_students', 'secret_code_hash', 'TEXT');
    safeAlter('collaboration_students', 'code_sent_at', 'INTEGER');
    safeAlter('collaboration_students', 'code_expires_at', 'INTEGER');
    safeAlter('collaboration_students', 'code_attempts', 'INTEGER NOT NULL DEFAULT 0');
    // Collab batch extra columns
    safeAlter('collaboration_batches', 'partner_id', 'TEXT');
    safeAlter('collaboration_batches', 'prefix', "TEXT NOT NULL DEFAULT 'COL'");
    safeAlter('collaboration_batches', 'bonus_months', 'INTEGER NOT NULL DEFAULT 2');
    safeAlter('collaboration_batches', 'total_slots', 'INTEGER NOT NULL DEFAULT 0');
    safeAlter('collaboration_batches', 'used_slots', 'INTEGER NOT NULL DEFAULT 0');
    safeAlter('collaboration_batches', 'secret_url_token', 'TEXT');
    
    // Check if info@hackerplus.in exists, and if so, force mfa_enabled to 1
    // if mfa_secret is set. Or better yet, we enforce MFA during bootstrap.

  // ── Missing table bootstraps (idempotent) ─────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS rate_limits (
      id        TEXT PRIMARY KEY,
      points    INTEGER NOT NULL DEFAULT 0,
      reset_at  INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_claims (
      user_id     TEXT NOT NULL,
      claim_date  TEXT NOT NULL,
      PRIMARY KEY (user_id, claim_date)
    );

    CREATE TABLE IF NOT EXISTS email_events (
      id            TEXT PRIMARY KEY,
      user_id       TEXT,
      event_type    TEXT NOT NULL,
      recipient     TEXT NOT NULL,
      subject       TEXT NOT NULL,
      status        TEXT NOT NULL DEFAULT 'sent',
      error_message TEXT,
      created_at    INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_email_events_user ON email_events(user_id);
    CREATE INDEX IF NOT EXISTS idx_email_events_type ON email_events(event_type);

    -- Coupon Partners (Fruzentrix etc.)
    CREATE TABLE IF NOT EXISTS coupon_partners (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      slug        TEXT UNIQUE NOT NULL,
      prefix      TEXT NOT NULL,
      active      INTEGER NOT NULL DEFAULT 1,
      created_at  INTEGER NOT NULL
    );

    -- Promo Coupons (DIWALI50, HP20 etc.)
    CREATE TABLE IF NOT EXISTS promo_coupons (
      id              TEXT PRIMARY KEY,
      code            TEXT UNIQUE NOT NULL,
      prefix          TEXT NOT NULL DEFAULT 'IND',
      plan            TEXT NOT NULL,
      duration_months INTEGER NOT NULL,
      is_free         INTEGER NOT NULL DEFAULT 1,
      discount_pct    INTEGER NOT NULL DEFAULT 0,
      max_uses        INTEGER NOT NULL DEFAULT 1,
      used_count      INTEGER NOT NULL DEFAULT 0,
      expires_at      INTEGER,
      created_at      INTEGER NOT NULL,
      created_by      TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_promo_coupons_code ON promo_coupons(code);

    -- Promo coupon usage tracking (prevents double-use per user)
    CREATE TABLE IF NOT EXISTS promo_coupon_uses (
      id          TEXT PRIMARY KEY,
      coupon_id   TEXT NOT NULL REFERENCES promo_coupons(id),
      user_id     TEXT NOT NULL REFERENCES users(id),
      used_at     INTEGER NOT NULL,
      UNIQUE(coupon_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_promo_uses_user ON promo_coupon_uses(user_id);

    -- hpvuln.in VAPT PoC Submissions (3-state verifier + OCR anchors + crypto math + anti-cheat pHash/dHash)
    CREATE TABLE IF NOT EXISTS hpvuln_submissions (
      id                   TEXT PRIMARY KEY,
      user_id              TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      vuln_id              TEXT,
      title                TEXT NOT NULL,
      endpoint             TEXT NOT NULL,
      http_method          TEXT NOT NULL,
      http_status          INTEGER NOT NULL,
      severity             TEXT,
      category             TEXT,
      verdict              TEXT NOT NULL,
      verdict_reason       TEXT NOT NULL,
      confidence           REAL NOT NULL DEFAULT 0,
      steps_to_reproduce   TEXT NOT NULL,
      output_observed      TEXT NOT NULL,
      crypto_payload       TEXT,
      crypto_algorithm     TEXT,
      crypto_verified      INTEGER NOT NULL DEFAULT 0,
      crypto_result_json   TEXT,
      ocr_text_excerpt     TEXT NOT NULL DEFAULT '',
      ocr_anchors_json     TEXT NOT NULL DEFAULT '{}',
      image_gate_status    TEXT NOT NULL DEFAULT 'incomplete',
      phash                TEXT NOT NULL DEFAULT '',
      dhash                TEXT NOT NULL DEFAULT '',
      is_duplicate         INTEGER NOT NULL DEFAULT 0,
      duplicate_of_id      TEXT,
      triage_upgrade_note  TEXT,
      review_ticket_id     TEXT,
      reviewed_by          TEXT,
      reviewed_at          INTEGER,
      created_at           INTEGER NOT NULL,
      updated_at           INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_hpvuln_sub_user ON hpvuln_submissions(user_id);
    CREATE INDEX IF NOT EXISTS idx_hpvuln_sub_verdict ON hpvuln_submissions(verdict);
    CREATE INDEX IF NOT EXISTS idx_hpvuln_sub_vuln ON hpvuln_submissions(vuln_id);
    CREATE INDEX IF NOT EXISTS idx_hpvuln_sub_created ON hpvuln_submissions(created_at);

    -- Per-user individual virtual hardening status (live hpvuln.in stays shared)
    CREATE TABLE IF NOT EXISTS hpvuln_hardening (
      user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      vuln_id        TEXT NOT NULL,
      status         TEXT NOT NULL DEFAULT 'hardened',
      submission_id  TEXT NOT NULL,
      hardened_at    INTEGER NOT NULL,
      PRIMARY KEY (user_id, vuln_id)
    );
    CREATE INDEX IF NOT EXISTS idx_hpvuln_hard_user ON hpvuln_hardening(user_id);

    -- Admin-managed overrides for canonical HPV-xxx registry entries
    CREATE TABLE IF NOT EXISTS hpvuln_registry_overrides (
      vuln_id           TEXT PRIMARY KEY,
      enabled           INTEGER NOT NULL DEFAULT 1,
      remediation_note  TEXT,
      updated_by        TEXT,
      updated_at        INTEGER NOT NULL
    );

    -- One-time anti-cheat replay ledger for rotating hpvuln.in HP-... HMAC stamps
    CREATE TABLE IF NOT EXISTS hpvuln_used_tokens (
      token_sha256   TEXT PRIMARY KEY,
      token_display  TEXT NOT NULL,
      user_id        TEXT NOT NULL,
      vuln_id        TEXT,
      endpoint       TEXT NOT NULL,
      submission_id  TEXT NOT NULL,
      used_at        INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_hpvuln_used_user ON hpvuln_used_tokens(user_id);

    -- Global cross-account media anti-theft ledger (SHA-256 + aHash + dHash + 70% center-crop hash)
    CREATE TABLE IF NOT EXISTS hpvuln_media_hashes (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      submission_id  TEXT NOT NULL,
      user_id        TEXT NOT NULL,
      media_type     TEXT NOT NULL, -- 'image' | 'video_frame' | 'video'
      sha256         TEXT NOT NULL,
      ahash          TEXT NOT NULL DEFAULT '',
      dhash          TEXT NOT NULL DEFAULT '',
      crop_hash      TEXT NOT NULL DEFAULT '',
      created_at     INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_hpvuln_mh_sha ON hpvuln_media_hashes(sha256);
    CREATE INDEX IF NOT EXISTS idx_hpvuln_mh_user ON hpvuln_media_hashes(user_id);
    CREATE INDEX IF NOT EXISTS idx_hpvuln_mh_sub ON hpvuln_media_hashes(submission_id);

    -- SQLite-enforced per-user deduplication for unique confirmed findings (0% extra, $0 extra on duplicate)
    CREATE UNIQUE INDEX IF NOT EXISTS idx_hpvuln_unique_confirmed
      ON hpvuln_submissions(user_id, vuln_id)
      WHERE verdict = 'confirmed' AND is_duplicate = 0 AND vuln_id IS NOT NULL;
  `);

  // Safe idempotent column additions for hpvuln_submissions upgrades
  for (const [col, def] of [
    ["submission_mode", "TEXT NOT NULL DEFAULT 'identify'"],
    ["after_phash", "TEXT"],
    ["after_anchors_json", "TEXT"],
    ["image_sharpness", "REAL"],
    ["signed_proof_status", "TEXT"],
    ["upgraded_from_severity", "TEXT"],
    ["vuln_name", "TEXT"],
    ["impact", "TEXT"],
    ["remediation_text", "TEXT"],
    ["marks_json", "TEXT"],
    ["annotated_count", "INTEGER NOT NULL DEFAULT 0"],
    ["video_filename", "TEXT"],
    ["video_sha256", "TEXT"],
    ["video_duration_sec", "REAL"],
    ["video_frame_count", "INTEGER NOT NULL DEFAULT 0"],
    ["video_analysis_json", "TEXT"],
    ["ai_provider", "TEXT"],
    ["ai_verdict_json", "TEXT"],
    ["mark_verdict_json", "TEXT"],
    ["hp_token_tag", "TEXT"],
    ["hp_token_status", "TEXT"],
    ["raw_request", "TEXT"],
    ["raw_response", "TEXT"],
    ["consistency_json", "TEXT"],
    ["is_locked", "INTEGER NOT NULL DEFAULT 1"],
    ["crypto_roundtrip_json", "TEXT"],
  ] as const) {
    try {
      db.exec(`ALTER TABLE hpvuln_submissions ADD COLUMN ${col} ${def}`);
    } catch {
      // already exists
    }
  }

  // Team / College / Institute Partnership Access Requests (College & Partner Students e.g. Fruzentrix)
  db.exec(`
    CREATE TABLE IF NOT EXISTS collab_requests (
      id                   TEXT PRIMARY KEY,
      applicant_type       TEXT NOT NULL CHECK (applicant_type IN ('college', 'institute')),
      full_name            TEXT NOT NULL,
      email                TEXT NOT NULL,
      phone                TEXT NOT NULL,
      organization_name    TEXT NOT NULL,
      college_email        TEXT,
      roll_number          TEXT,
      department_year      TEXT,
      institute_student_id TEXT,
      institute_batch      TEXT,
      institute_reg_email  TEXT,
      address              TEXT NOT NULL,
      notes                TEXT,
      status               TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
      approved_months      INTEGER,
      admin_note           TEXT,
      reviewed_by          TEXT,
      reviewed_at          INTEGER,
      activation_code_id   TEXT,
      created_at           INTEGER NOT NULL,
      updated_at           INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_collab_req_status ON collab_requests(status);
    CREATE INDEX IF NOT EXISTS idx_collab_req_email ON collab_requests(email);

    -- Single-use SHA-256 hashed activation codes bound to the verified applicant email
    CREATE TABLE IF NOT EXISTS collab_activation_codes (
      id                  TEXT PRIMARY KEY,
      request_id          TEXT NOT NULL REFERENCES collab_requests(id) ON DELETE CASCADE,
      code_hash           TEXT UNIQUE NOT NULL,
      code_preview        TEXT NOT NULL,
      bound_email         TEXT NOT NULL,
      duration_months     INTEGER NOT NULL,
      status              TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REDEEMED', 'REVOKED', 'EXPIRED')),
      redeemed_by_user_id TEXT,
      redeemed_at         INTEGER,
      expires_at          INTEGER NOT NULL,
      created_by          TEXT,
      created_at          INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_collab_codes_hash ON collab_activation_codes(code_hash);
    CREATE INDEX IF NOT EXISTS idx_collab_codes_email ON collab_activation_codes(bound_email);

    -- LinkedIn / OpenAI style 1-trial-per-account & cancel-at-period-end state
    CREATE TABLE IF NOT EXISTS subscription_trials (
      user_id             TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      plan                TEXT NOT NULL DEFAULT 'PREMIUM',
      status              TEXT NOT NULL DEFAULT 'TRIALING' CHECK (status IN ('TRIALING', 'ACTIVE', 'CANCEL_AT_PERIOD_END', 'CANCELLED', 'EXPIRED')),
      trial_started_at    INTEGER NOT NULL,
      trial_ends_at       INTEGER NOT NULL,
      cancel_requested_at INTEGER,
      gateway             TEXT NOT NULL DEFAULT 'test_mode',
      gateway_sub_id      TEXT,
      updated_at          INTEGER NOT NULL
    );
  `);
}

//  Security event logger (used by multiple services) 

export function logSecurityEvent(opts: {
  eventType: string;
  userId?: string | null;
  ip?: string | null;
  details?: Record<string, unknown>;
  severity?: "info" | "warn" | "error" | "critical";
}): void {
  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO security_events (event_type, user_id, ip, details, severity, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      opts.eventType,
      opts.userId ?? null,
      opts.ip ?? null,
      JSON.stringify(opts.details ?? {}),
      opts.severity ?? "info",
      Date.now()
    );
  } catch {
    // Never let audit logging crash the app
  }
}

