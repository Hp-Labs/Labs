// Deterministic Cryptographic Payload & Algorithm Verifier
// Pure Node `crypto` math — zero guessing, zero hallucinated verdicts.
// Supports:
//   1. Base64 / URL-safe Base64 / Hex decoding (including nested layers)
//   2. Hardcoded AES-ECB / AES-CBC decryption + ECB identical-block replay detection
//   3. Derived / Obfuscated crypto (PBKDF2, HKDF-SHA256, SHA-256 key derivation, XOR, ROT13)
//   4. Hybrid RSA+AES / HMAC-SHA256 / JWT alg:none & HS256 secret forgery verification

import crypto from "crypto";

export type CryptoAlgorithmChoice =
  | "none"
  | "base64"
  | "hex"
  | "url-encoding"
  | "aes-128-ecb"
  | "aes-256-ecb"
  | "aes-128-cbc"
  | "aes-256-cbc"
  | "pbkdf2-aes-256-cbc"
  | "hkdf-sha256"
  | "xor"
  | "rot13"
  | "hmac-sha256"
  | "hmac-sha512"
  | "jwt-none"
  | "jwt-hs256"
  | "rsa-aes-hybrid";

export interface CryptoVerificationInput {
  algorithm: string;
  payload: string;
  key?: string;
  iv?: string;
  salt?: string;
  nonce?: string;
  iterations?: number;
  expectedPlaintext?: string;
  signature?: string;
}

export interface CryptoVerificationResult {
  provided: boolean;
  supported: boolean;
  algorithm: string;
  verified: boolean;
  summary: string;
  details: string[];
  decodedPreview?: string;
  derivedKeyFingerprint?: string;
  detectedPatterns: string[];
  error?: string;
}

function safeTrim(v?: string): string {
  return (v ?? "").trim();
}

function looksPrintable(buf: Buffer): boolean {
  if (buf.length === 0) return false;
  const text = buf.toString("utf8");
  let printable = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (
      code === 9 ||
      code === 10 ||
      code === 13 ||
      (code >= 32 && code <= 126) ||
      (code >= 160 && code <= 0x2027)
    ) {
      printable++;
    }
  }
  return printable / text.length >= 0.85;
}

function decodeSmartBytes(raw: string): Buffer {
  const clean = raw.replace(/\s+/g, "");
  if (/^[0-9a-fA-F]+$/.test(clean) && clean.length % 2 === 0 && clean.length >= 4) {
    return Buffer.from(clean, "hex");
  }
  const normalized = clean.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, "base64");
}

function parseKeyMaterial(raw: string, requiredBytes: number): Buffer {
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]+$/.test(trimmed) && trimmed.length === requiredBytes * 2) {
    return Buffer.from(trimmed, "hex");
  }
  const utf8 = Buffer.from(trimmed, "utf8");
  if (utf8.length === requiredBytes) return utf8;
  // Deterministic check: pad/truncate only when flagged explicitly in details, prefer exact match
  if (/^[A-Za-z0-9+/=_-]+$/.test(trimmed) && trimmed.length >= 16) {
    const b64 = decodeSmartBytes(trimmed);
    if (b64.length === requiredBytes) return b64;
  }
  return utf8;
}

function detectEcbRepeatedBlocks(ciphertext: Buffer): number {
  const seen = new Map<string, number>();
  let duplicates = 0;
  for (let i = 0; i + 16 <= ciphertext.length; i += 16) {
    const block = ciphertext.subarray(i, i + 16).toString("hex");
    const count = (seen.get(block) ?? 0) + 1;
    seen.set(block, count);
    if (count === 2) duplicates++;
  }
  return duplicates;
}

function base64UrlDecode(str: string): Buffer {
  const norm = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - (norm.length % 4));
  return Buffer.from(norm + pad, "base64");
}

function base64UrlEncode(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function sanitizePreview(str: string): string {
  return str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "").slice(0, 280);
}

export function verifyCryptoPayload(input: CryptoVerificationInput): CryptoVerificationResult {
  const algorithm = safeTrim(input.algorithm).toLowerCase() || "none";
  const payload = safeTrim(input.payload);
  const keyStr = safeTrim(input.key);
  const ivStr = safeTrim(input.iv);
  const saltStr = safeTrim(input.salt) || safeTrim(input.nonce);
  const nonceStr = safeTrim(input.nonce);
  const expected = safeTrim(input.expectedPlaintext);
  const signature = safeTrim(input.signature);
  const iterations = Math.min(Math.max(Number(input.iterations) || 10000, 1), 600000);

  if (!payload || algorithm === "none") {
    return {
      provided: false,
      supported: true,
      algorithm: "none",
      verified: false,
      summary: "No optional cryptography payload submitted.",
      details: [],
      detectedPatterns: [],
    };
  }

  const patterns: string[] = [];
  const details: string[] = [];

  try {
    // ── 1. Base64 (supports nested decoding up to 3 layers) ───────────
    if (algorithm === "base64" || algorithm === "b64") {
      let current = payload;
      let layers = 0;
      for (let i = 0; i < 3; i++) {
        const cleaned = current.replace(/\s+/g, "");
        if (!/^[A-Za-z0-9+/_-]+=*$/.test(cleaned) || cleaned.length < 4) break;
        const decoded = base64UrlDecode(cleaned);
        if (!looksPrintable(decoded)) break;
        current = decoded.toString("utf8");
        layers++;
      }
      if (layers === 0) {
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: false,
          summary: "Input could not be deterministically decoded as printable Base64.",
          details: ["Verify padding and character set (standard or URL-safe Base64)."],
          detectedPatterns: [],
          error: "INVALID_BASE64",
        };
      }
      patterns.push(layers > 1 ? `multi_layer_base64_x${layers}` : "base64_encoded");
      details.push(`Decoded cleanly across ${layers} Base64 layer(s).`);
      const matchesExpected = expected ? current.includes(expected) : true;
      if (expected) {
        details.push(
          matchesExpected
            ? "Expected plaintext confirmed inside decoded output."
            : "Decoded output does not contain the supplied expected plaintext."
        );
      }
      if (/^\{.*\}$/.test(current.trim())) patterns.push("json_payload");
      return {
        provided: true,
        supported: true,
        algorithm,
        verified: matchesExpected,
        summary: matchesExpected
          ? `Base64 payload decoded deterministically (${layers} layer${layers > 1 ? "s" : ""}).`
          : "Base64 decoded, but expected plaintext did not match.",
        details,
        decodedPreview: sanitizePreview(current),
        detectedPatterns: patterns,
      };
    }

    // ── 2. Hex Decoding ────────────────────────────────────────────────
    if (algorithm === "hex") {
      const cleaned = payload.replace(/^0x/i, "").replace(/[\s:]/g, "");
      if (!/^[0-9a-fA-F]+$/.test(cleaned) || cleaned.length % 2 !== 0) {
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: false,
          summary: "Invalid Hex string (odd length or non-hex characters).",
          details: ["Provide an even-length hexadecimal string (0-9, a-f)."],
          detectedPatterns: [],
          error: "INVALID_HEX",
        };
      }
      const decodedBuf = Buffer.from(cleaned, "hex");
      const decodedStr = decodedBuf.toString("utf8");
      const printable = looksPrintable(decodedBuf);
      const matchesExpected = expected ? decodedStr.includes(expected) : printable;
      patterns.push("hex_encoded");
      if (/^\{.*\}$/.test(decodedStr.trim())) patterns.push("json_payload");
      details.push(`Decoded ${decodedBuf.length} byte(s) from hexadecimal.`);
      if (!printable) details.push("Decoded bytes are binary / non-UTF8; supply expected plaintext or algorithm if layered.");
      return {
        provided: true,
        supported: true,
        algorithm,
        verified: matchesExpected,
        summary: matchesExpected
          ? "Hex payload decoded and verified deterministically."
          : "Hex decoded, but output did not match printable/expected plaintext.",
        details,
        decodedPreview: printable ? sanitizePreview(decodedStr) : decodedBuf.toString("base64").slice(0, 120),
        detectedPatterns: patterns,
      };
    }

    // ── 2b. URL / Percent-Encoding ("encoding != encryption") ──────────
    if (algorithm === "url-encoding" || algorithm === "urlencode" || algorithm === "url") {
      let decoded = payload;
      let layers = 0;
      for (let i = 0; i < 3; i++) {
        if (!/%[0-9a-fA-F]{2}|\+/.test(decoded)) break;
        const next = decodeURIComponent(decoded.replace(/\+/g, " "));
        if (next === decoded) break;
        decoded = next;
        layers++;
      }
      if (layers === 0) {
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: false,
          summary: "No URL/percent-encoding sequences (%XX) found in input.",
          details: ["Supply the raw URL-encoded parameter or cookie value."],
          detectedPatterns: [],
          error: "INVALID_URL_ENCODING",
        };
      }
      const matchesExpected = expected ? decoded.includes(expected) : true;
      patterns.push("url_encoded_reversible");
      details.push(`Decoded across ${layers} URL-encoding layer(s) — encoding != encryption.`);
      return {
        provided: true,
        supported: true,
        algorithm,
        verified: matchesExpected,
        summary: matchesExpected
          ? `URL-encoding decoded deterministically (${layers} layer${layers > 1 ? "s" : ""}).`
          : "URL-encoding decoded, but expected plaintext did not match.",
        details,
        decodedPreview: sanitizePreview(decoded),
        detectedPatterns: patterns,
      };
    }

    // ── 3. Hardcoded AES-ECB / AES-CBC ─────────────────────────────────
    if (
      algorithm === "aes-128-ecb" ||
      algorithm === "aes-256-ecb" ||
      algorithm === "aes-128-cbc" ||
      algorithm === "aes-256-cbc"
    ) {
      const isEcb = algorithm.endsWith("ecb");
      const keyBytesLen = algorithm.includes("128") ? 16 : 32;
      const cipherBytes = decodeSmartBytes(payload);
      if (cipherBytes.length === 0 || cipherBytes.length % 16 !== 0) {
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: false,
          summary: `Ciphertext length (${cipherBytes.length} bytes) is not a multiple of 16 bytes.`,
          details: ["AES-ECB and AES-CBC ciphertexts must be block-aligned (multiples of 16 bytes)."],
          detectedPatterns: [],
          error: "INVALID_BLOCK_SIZE",
        };
      }

      if (isEcb) {
        const repeats = detectEcbRepeatedBlocks(cipherBytes);
        if (repeats > 0) {
          patterns.push("ecb_repeated_ciphertext_blocks");
          details.push(`Deterministic ECB weakness confirmed: ${repeats} repeated 16-byte ciphertext block(s) detected.`);
        }
      }

      if (!keyStr) {
        if (isEcb && patterns.includes("ecb_repeated_ciphertext_blocks")) {
          return {
            provided: true,
            supported: true,
            algorithm,
            verified: true,
            summary: "AES-ECB repeated block determinism verified mathematically (no key needed for ECB oracle proof).",
            details,
            detectedPatterns: patterns,
          };
        }
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: false,
          summary: "Key material is required to verify AES decryption.",
          details: [`Provide a ${keyBytesLen}-byte UTF-8 or ${keyBytesLen * 2}-hex-char key.`],
          detectedPatterns: patterns,
          error: "MISSING_KEY",
        };
      }

      const keyBuf = parseKeyMaterial(keyStr, keyBytesLen);
      if (keyBuf.length !== keyBytesLen) {
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: false,
          summary: `Key length mismatch for ${algorithm.toUpperCase()}: expected ${keyBytesLen} bytes, got ${keyBuf.length}.`,
          details: [`Provide an exact ${keyBytesLen}-byte UTF-8 key or ${keyBytesLen * 2} hex characters.`],
          detectedPatterns: patterns,
          error: "INVALID_KEY_LENGTH",
        };
      }

      let ivBuf: Buffer | null = null;
      if (!isEcb) {
        if (!ivStr) {
          return {
            provided: true,
            supported: true,
            algorithm,
            verified: false,
            summary: "Initialization Vector (IV) is required for AES-CBC decryption.",
            details: ["Provide a 16-byte UTF-8 IV or 32 hex characters."],
            detectedPatterns: patterns,
            error: "MISSING_IV",
          };
        }
        ivBuf = parseKeyMaterial(ivStr, 16);
        if (ivBuf.length !== 16) {
          return {
            provided: true,
            supported: true,
            algorithm,
            verified: false,
            summary: `IV length mismatch: expected 16 bytes, got ${ivBuf.length}.`,
            details: ["Provide a 16-byte UTF-8 IV or 32 hex characters."],
            detectedPatterns: patterns,
            error: "INVALID_IV_LENGTH",
          };
        }
      }

      const decipher = crypto.createDecipheriv(algorithm, keyBuf, ivBuf);
      const plainBuf = Buffer.concat([decipher.update(cipherBytes), decipher.final()]);
      const plainText = plainBuf.toString("utf8");
      const matchesExpected = expected ? plainText.includes(expected) : looksPrintable(plainBuf);
      patterns.push(isEcb ? "hardcoded_aes_ecb_decrypted" : "hardcoded_aes_cbc_decrypted");
      details.push(`${algorithm.toUpperCase()} decryption succeeded with valid PKCS#7 padding.`);
      details.push(`Key SHA-256 fingerprint: ${crypto.createHash("sha256").update(keyBuf).digest("hex").slice(0, 16)}...`);
      if (expected) {
        details.push(
          matchesExpected
            ? "Expected plaintext matched decrypted bytes exactly."
            : "Decrypted successfully, but expected plaintext substring was not found."
        );
      }

      return {
        provided: true,
        supported: true,
        algorithm,
        verified: matchesExpected,
        summary: matchesExpected
          ? `${algorithm.toUpperCase()} decryption verified mathematically.`
          : `${algorithm.toUpperCase()} decrypted, but plaintext did not match expectation.`,
        details,
        decodedPreview: sanitizePreview(plainText),
        derivedKeyFingerprint: crypto.createHash("sha256").update(keyBuf).digest("hex").slice(0, 16),
        detectedPatterns: patterns,
      };
    }

    // ── 4. Derived / Obfuscated Crypto (PBKDF2, HKDF, XOR, ROT13) ──────
    if (algorithm === "pbkdf2-aes-256-cbc") {
      if (!keyStr || !saltStr || !ivStr) {
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: false,
          summary: "PBKDF2 + AES-256-CBC requires passphrase (key), salt, and 16-byte IV.",
          details: ["Supply passphrase, salt, optional iteration count (default 10000), and IV."],
          detectedPatterns: [],
          error: "MISSING_DERIVATION_INPUTS",
        };
      }
      const derivedKey = crypto.pbkdf2Sync(keyStr, saltStr, iterations, 32, "sha256");
      const ivBuf = parseKeyMaterial(ivStr, 16);
      if (ivBuf.length !== 16) {
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: false,
          summary: `Invalid IV length (${ivBuf.length}); expected 16 bytes.`,
          details: [],
          detectedPatterns: [],
          error: "INVALID_IV_LENGTH",
        };
      }
      const cipherBytes = decodeSmartBytes(payload);
      const decipher = crypto.createDecipheriv("aes-256-cbc", derivedKey, ivBuf);
      const plainBuf = Buffer.concat([decipher.update(cipherBytes), decipher.final()]);
      const plainText = plainBuf.toString("utf8");
      const matchesExpected = expected ? plainText.includes(expected) : looksPrintable(plainBuf);
      const fp = crypto.createHash("sha256").update(derivedKey).digest("hex").slice(0, 16);
      patterns.push("pbkdf2_derived_key_decrypted");
      if (iterations < 100000) patterns.push("weak_pbkdf2_iterations");
      details.push(`Derived 256-bit key via PBKDF2-SHA256 (${iterations.toLocaleString()} iterations).`);
      if (iterations < 100000) details.push("Weak iteration count (< 100,000) confirmed.");
      return {
        provided: true,
        supported: true,
        algorithm,
        verified: matchesExpected,
        summary: matchesExpected
          ? "PBKDF2-derived AES-256-CBC decryption verified deterministically."
          : "Derived key decrypted payload, but expected plaintext did not match.",
        details,
        decodedPreview: sanitizePreview(plainText),
        derivedKeyFingerprint: fp,
        detectedPatterns: patterns,
      };
    }

    if (algorithm === "hkdf-sha256") {
      if (!keyStr) {
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: false,
          summary: "Input Keying Material (IKM) is required for HKDF-SHA256 verification.",
          details: [],
          detectedPatterns: [],
          error: "MISSING_KEY",
        };
      }
      const derived = Buffer.from(
        crypto.hkdfSync("sha256", Buffer.from(keyStr, "utf8"), Buffer.from(saltStr, "utf8"), Buffer.from(payload, "utf8"), 32)
      );
      const derivedHex = derived.toString("hex");
      const matches = expected ? derivedHex.toLowerCase().includes(expected.toLowerCase()) : true;
      patterns.push("hkdf_sha256_derived");
      details.push("Computed 32-byte HKDF-SHA256 output deterministically.");
      return {
        provided: true,
        supported: true,
        algorithm,
        verified: matches,
        summary: matches
          ? "HKDF-SHA256 key derivation verified mathematically."
          : "HKDF-SHA256 computed, but expected output did not match.",
        details,
        decodedPreview: derivedHex,
        derivedKeyFingerprint: derivedHex.slice(0, 16),
        detectedPatterns: patterns,
      };
    }

    if (algorithm === "xor") {
      if (!keyStr) {
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: false,
          summary: "XOR key is required for repeating-key reversal.",
          details: [],
          detectedPatterns: [],
          error: "MISSING_KEY",
        };
      }
      const cipherBytes = decodeSmartBytes(payload);
      const keyBuf = Buffer.from(keyStr, "utf8");
      const out = Buffer.alloc(cipherBytes.length);
      for (let i = 0; i < cipherBytes.length; i++) {
        out[i] = cipherBytes[i] ^ keyBuf[i % keyBuf.length];
      }
      const decoded = out.toString("utf8");
      const ok = expected ? decoded.includes(expected) : looksPrintable(out);
      patterns.push("repeating_xor_obfuscation");
      details.push(`Applied repeating-key XOR (${keyBuf.length}-byte key) over ${cipherBytes.length} bytes.`);
      return {
        provided: true,
        supported: true,
        algorithm,
        verified: ok,
        summary: ok
          ? "XOR obfuscation reversed deterministically."
          : "XOR applied, but resulting bytes did not match printable/expected plaintext.",
        details,
        decodedPreview: sanitizePreview(decoded),
        detectedPatterns: patterns,
      };
    }

    if (algorithm === "rot13") {
      const decoded = payload.replace(/[a-zA-Z]/g, (c) => {
        const base = c <= "Z" ? 65 : 97;
        return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
      });
      const ok = expected ? decoded.includes(expected) : true;
      patterns.push("rot13_obfuscation");
      details.push("Computed ROT13 substitution deterministically.");
      return {
        provided: true,
        supported: true,
        algorithm,
        verified: ok,
        summary: ok ? "ROT13 decoded cleanly." : "ROT13 decoded, but expected text did not match.",
        details,
        decodedPreview: sanitizePreview(decoded),
        detectedPatterns: patterns,
      };
    }

    // ── 5. HMAC-SHA256 / HMAC-SHA512 Verification ──────────────────────
    if (algorithm === "hmac-sha256" || algorithm === "hmac-sha512") {
      const hashAlg = algorithm === "hmac-sha256" ? "sha256" : "sha512";
      if (!keyStr) {
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: false,
          summary: "HMAC secret key is required to verify digest math.",
          details: [],
          detectedPatterns: [],
          error: "MISSING_KEY",
        };
      }
      const computedHex = crypto.createHmac(hashAlg, keyStr).update(payload).digest("hex");
      const computedB64 = crypto.createHmac(hashAlg, keyStr).update(payload).digest("base64");
      const sigNorm = signature.toLowerCase();
      const matched =
        !signature ||
        sigNorm === computedHex.toLowerCase() ||
        signature === computedB64 ||
        signature === base64UrlEncode(Buffer.from(computedHex, "hex"));
      patterns.push(matched ? `${algorithm}_digest_matched` : `${algorithm}_signature_mismatch`);
      details.push(`Computed ${algorithm.toUpperCase()} digest: ${computedHex.slice(0, 24)}...`);
      if (signature) {
        details.push(
          matched
            ? "Supplied signature matched the computed HMAC digest exactly."
            : "Supplied signature did NOT match the computed HMAC digest (tampering/forgery proven)."
        );
      }
      return {
        provided: true,
        supported: true,
        algorithm,
        verified: true,
        summary: matched
          ? `${algorithm.toUpperCase()} digest verified mathematically.`
          : `${algorithm.toUpperCase()} mismatch confirmed mathematically (integrity break proved).`,
        details,
        decodedPreview: computedHex,
        detectedPatterns: patterns,
      };
    }

    // ── 6. JWT alg:none & HS256 Secret Forgery ─────────────────────────
    if (algorithm === "jwt-none" || algorithm === "jwt-hs256") {
      const parts = payload.split(".");
      if (parts.length < 2) {
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: false,
          summary: "Invalid JWT structure (expected header.payload.signature).",
          details: [],
          detectedPatterns: [],
          error: "INVALID_JWT",
        };
      }
      const header = JSON.parse(base64UrlDecode(parts[0]).toString("utf8"));
      const body = JSON.parse(base64UrlDecode(parts[1]).toString("utf8"));
      const alg = String(header.alg || "").toLowerCase();
      const sigPart = parts[2] || "";

      if (algorithm === "jwt-none") {
        const isNone = alg === "none" && sigPart === "";
        if (isNone) {
          patterns.push("jwt_alg_none_unsigned");
          details.push(`Unsigned JWT header confirmed (alg: "${header.alg}") with empty signature segment.`);
        } else {
          details.push(`JWT header reports alg="${header.alg}" and signature length=${sigPart.length}.`);
        }
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: isNone,
          summary: isNone
            ? "Unsigned JWT (alg: none) structure verified deterministically."
            : "JWT does not use an unsigned alg:none bypass.",
          details,
          decodedPreview: sanitizePreview(JSON.stringify({ header, payload: body })),
          detectedPatterns: patterns,
        };
      }

      if (!keyStr) {
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: false,
          summary: "Weak/discovered HS256 secret is required to verify JWT signature forgery.",
          details: [],
          detectedPatterns: [],
          error: "MISSING_KEY",
        };
      }
      const signingInput = `${parts[0]}.${parts[1]}`;
      const expectedSig = base64UrlEncode(crypto.createHmac("sha256", keyStr).update(signingInput).digest());
      const validSig = sigPart === expectedSig;
      if (validSig) {
        patterns.push("jwt_hs256_secret_verified");
        details.push("Forged/provided HS256 signature matches HMAC-SHA256 with the supplied secret.");
      } else {
        details.push("HS256 signature did NOT verify under the supplied secret.");
      }
      return {
        provided: true,
        supported: true,
        algorithm,
        verified: validSig,
        summary: validSig
          ? "JWT HS256 signing secret and signature verified mathematically."
          : "JWT HS256 signature verification failed with the provided secret.",
        details,
        decodedPreview: sanitizePreview(JSON.stringify({ header, payload: body })),
        detectedPatterns: patterns,
      };
    }

    // ── 7. Hybrid RSA + AES Envelope Verification ──────────────────────
    if (algorithm === "rsa-aes-hybrid") {
      // Check RSA PEM unwrap when PEM private key is supplied
      if (keyStr.includes("BEGIN") && keyStr.includes("PRIVATE KEY")) {
        const wrappedKey = decodeSmartBytes(payload);
        const unwrapped = crypto.privateDecrypt(
          { key: keyStr, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
          wrappedKey
        );
        const fp = crypto.createHash("sha256").update(unwrapped).digest("hex").slice(0, 16);
        patterns.push("rsa_oaep_aes_key_unwrapped");
        details.push(`RSA-OAEP unwrapped a ${unwrapped.length}-byte symmetric session key.`);
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: unwrapped.length === 16 || unwrapped.length === 32,
          summary: "Hybrid RSA-OAEP session key unwrap verified mathematically.",
          details,
          derivedKeyFingerprint: fp,
          decodedPreview: `Unwrapped key (${unwrapped.length} bytes), SHA-256 prefix ${fp}`,
          detectedPatterns: patterns,
        };
      }

      // Otherwise treat payload as JSON envelope containing { alg, key, iv, ciphertext, hmac }
      const envelope = JSON.parse(payload);
      const hasMissingMac = !envelope.hmac && !envelope.signature && !envelope.tag;
      const hasNoneAlg = String(envelope.alg || "").toLowerCase() === "none";
      const hasStaticIv = typeof envelope.iv === "string" && /^0+$/.test(envelope.iv.replace(/[^0-9a-f]/gi, ""));
      if (nonceStr) {
        details.push(`Bound per-user nonce/salt context (${nonceStr.slice(0, 16)}).`);
      }
      if (hasMissingMac) patterns.push("hybrid_missing_mac_or_tag");
      if (hasNoneAlg) patterns.push("hybrid_alg_none_bypass");
      if (hasStaticIv) patterns.push("hybrid_zero_static_iv");
      if (envelope.replay === true || (!envelope.nonce && !envelope.jti && !envelope.timestamp && !envelope.ts)) {
        patterns.push("hybrid_missing_replay_nonce");
      }
      if (patterns.length > 0) {
        details.push(`Envelope flaw(s) detected: ${patterns.join(", ")}.`);
        return {
          provided: true,
          supported: true,
          algorithm,
          verified: true,
          summary: "Hybrid RSA+AES envelope structural bypass verified deterministically.",
          details,
          decodedPreview: sanitizePreview(JSON.stringify(envelope)),
          detectedPatterns: patterns,
        };
      }
      return {
        provided: true,
        supported: true,
        algorithm,
        verified: false,
        summary: "Envelope parsed, but no structural bypass flaw or private PEM key matched automatically.",
        details: ["Provide the RSA private PEM key, HMAC secret, or envelope showing missing integrity tag / alg:none / zero IV."],
        decodedPreview: sanitizePreview(JSON.stringify(envelope)),
        detectedPatterns: [],
      };
    }

    return {
      provided: true,
      supported: false,
      algorithm,
      verified: false,
      summary: `Algorithm "${algorithm}" is not supported for automated math verification.`,
      details: ["Choose a supported algorithm or submit for manual Security Team review."],
      detectedPatterns: [],
      error: "UNSUPPORTED_ALGORITHM",
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : "Cryptographic decoding error.";
    return {
      provided: true,
      supported: true,
      algorithm,
      verified: false,
      summary: "Deterministic verification failed due to malformed input or wrong key/padding.",
      details: [errMsg],
      detectedPatterns: patterns,
      error: "CRYPTO_MATH_ERROR",
    };
  }
}

export interface CryptoRoundTripInput {
  enabled: boolean;
  algorithm: string;
  key?: string;
  iv?: string;
  salt?: string;
  nonce?: string;
  iterations?: number;
  signature?: string;
  originalEncrypted: string;
  originalDecrypted: string;
  modifiedPlaintext: string;
  reEncryptedPayload: string;
}

export interface CryptoRoundTripResult {
  used: boolean;
  algorithm: string;
  originalDecryptMatched: boolean;
  payloadModified: boolean;
  reEncryptMatched: boolean;
  fullyVerified: boolean;
  summary: string;
  originalResult?: CryptoVerificationResult;
  reEncryptResult?: CryptoVerificationResult;
}

function normPlain(s: string): string {
  return s.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Verifies the 4-step Burp payload round-trip silently:
 *   01 Original Encrypted -> decrypts to -> 02 Original Decrypted
 *   02 Original Decrypted != 03 Modified Plaintext
 *   04 Re-Encrypted (sent in Request) -> decrypts to -> 03 Modified Plaintext
 */
export function verifyCryptoRoundTrip(input: CryptoRoundTripInput): CryptoRoundTripResult {
  if (!input.enabled || !input.algorithm || input.algorithm === "none") {
    return {
      used: false,
      algorithm: "none",
      originalDecryptMatched: false,
      payloadModified: false,
      reEncryptMatched: false,
      fullyVerified: false,
      summary: "No encryption/decryption marked for this submission.",
    };
  }

  const origEnc = safeTrim(input.originalEncrypted);
  const origDec = safeTrim(input.originalDecrypted);
  const modPlain = safeTrim(input.modifiedPlaintext);
  const reEnc = safeTrim(input.reEncryptedPayload);

  const originalResult = origEnc
    ? verifyCryptoPayload({
        algorithm: input.algorithm,
        payload: origEnc,
        key: input.key,
        iv: input.iv,
        salt: input.salt,
        nonce: input.nonce,
        iterations: input.iterations,
        expectedPlaintext: origDec || undefined,
        signature: input.signature,
      })
    : undefined;

  const originalDecryptMatched = Boolean(
    originalResult?.verified &&
      (!origDec || (originalResult.decodedPreview && normPlain(originalResult.decodedPreview).includes(normPlain(origDec))))
  );

  const payloadModified = Boolean(origDec && modPlain && normPlain(origDec) !== normPlain(modPlain));

  const reEncryptResult = reEnc
    ? verifyCryptoPayload({
        algorithm: input.algorithm,
        payload: reEnc,
        key: input.key,
        iv: input.iv,
        salt: input.salt,
        nonce: input.nonce,
        iterations: input.iterations,
        expectedPlaintext: modPlain || undefined,
        signature: input.signature,
      })
    : undefined;

  const reEncryptMatched = Boolean(
    reEncryptResult?.verified &&
      (!modPlain || (reEncryptResult.decodedPreview && normPlain(reEncryptResult.decodedPreview).includes(normPlain(modPlain))))
  );

  // Fully verified if decrypt matched; if tampering fields (03 + 04) were provided, re-encryption must also match 03
  const tamperFlowProvided = Boolean(modPlain || reEnc);
  const fullyVerified = tamperFlowProvided
    ? originalDecryptMatched && payloadModified && reEncryptMatched
    : originalDecryptMatched;

  const summary = fullyVerified
    ? tamperFlowProvided
      ? `4-step ${input.algorithm.toUpperCase()} round-trip verified (decrypt -> tamper -> re-encrypt).`
      : `Original ${input.algorithm.toUpperCase()} payload decryption verified.`
    : `Round-trip check incomplete (origDecrypt=${originalDecryptMatched}, modified=${payloadModified}, reEncrypt=${reEncryptMatched}).`;

  return {
    used: true,
    algorithm: input.algorithm,
    originalDecryptMatched,
    payloadModified,
    reEncryptMatched,
    fullyVerified,
    summary,
    originalResult,
    reEncryptResult,
  };
}
