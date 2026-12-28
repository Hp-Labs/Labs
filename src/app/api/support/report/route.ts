import { NextResponse } from "next/server";
import { getSession } from "@/lib/services/sessionStore";
import { createTicket } from "@/lib/services/ticketStore";

export async function POST(req: Request) {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader.match(/hplabs_session_id=([^;]+)/);
  const authSessionId = match ? match[1].trim() : null;

  if (!authSessionId) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const sessionUser = getSession(authSessionId);
  if (!sessionUser?.id) {
    return NextResponse.json({ success: false, message: "Invalid session" }, { status: 401 });
  }

  let body: { issueDescription?: string; labId?: string; labSessionId?: string; errorCode?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }

  if (!body.issueDescription?.trim()) {
    return NextResponse.json({ success: false, message: "Issue description is required" }, { status: 400 });
  }

  const ticket = createTicket({
    userId: sessionUser.id,
    name: sessionUser.name || sessionUser.username || "Researcher",
    email: sessionUser.email || "no-email@hackerplus.in",
    phone: "",
    issueDescription: body.issueDescription.trim(),
    labId: body.labId,
    sessionId: body.labSessionId,
    errorCode: body.errorCode,
    systemDiagnostics: {
      timestamp: new Date().toISOString(),
      userAgent: req.headers.get("user-agent") || "unknown",
    },
    remediationAttempts: [],
  });

  return NextResponse.json({
    success: true,
    ticketId: ticket.ticketId,
    botAttempted: false,
    remediationNotes: [],
    message: "Ticket logged cleanly. Our security support team will review and respond shortly.",
  });
}
