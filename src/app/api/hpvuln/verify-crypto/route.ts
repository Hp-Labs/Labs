import { NextResponse } from "next/server";
import { getSession } from "@/lib/services/sessionStore";
import { consumeRateLimit } from "@/lib/services/rateLimiter";
import { verifyCryptoPayload } from "@/lib/hpvuln/cryptoVerifier";

export async function POST(req: Request) {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader.match(/hplabs_session_id=([^;]+)/);
  const authSessionId = match ? match[1].trim() : null;
  const sessionUser = authSessionId ? getSession(authSessionId) : null;

  const rateKey = sessionUser?.id
    ? `crypto_verify_${sessionUser.id}`
    : `crypto_verify_ip_${req.headers.get("x-forwarded-for") || "local"}`;

  if (!consumeRateLimit(rateKey, 20, 60_000)) {
    return NextResponse.json(
      { success: false, message: "Rate limit exceeded. Try again in a moment." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const result = verifyCryptoPayload({
      algorithm: String(body.algorithm || "none"),
      payload: String(body.payload || ""),
      key: typeof body.key === "string" ? body.key : undefined,
      iv: typeof body.iv === "string" ? body.iv : undefined,
      salt: typeof body.salt === "string" ? body.salt : undefined,
      nonce: typeof body.nonce === "string" ? body.nonce : undefined,
      iterations: body.iterations ? Number(body.iterations) : undefined,
      expectedPlaintext: typeof body.expectedPlaintext === "string" ? body.expectedPlaintext : undefined,
      signature: typeof body.signature === "string" ? body.signature : undefined,
    });

    return NextResponse.json({ success: true, result });
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
  }
}
