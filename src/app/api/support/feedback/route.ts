import { NextResponse } from "next/server";
import { getSession } from "@/lib/services/sessionStore";
import { updateTicketStatus, getTicket } from "@/lib/services/ticketStore";
import { notifyUserOfResolution, notifySupportTeam } from "@/lib/services/notificationService";

export async function POST(req: Request) {
  // 1. Auth — resolve userId from session cookie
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

  // 2. Parse request body
  let body;
  try {
    body = await req.json();
  } catch (e) {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }

  const { ticketId, botFixed } = body;

  if (!ticketId || typeof botFixed !== "boolean") {
    return NextResponse.json({ success: false, message: "ticketId and botFixed are required" }, { status: 400 });
  }

  const ticket = getTicket(ticketId);
  if (!ticket) {
    return NextResponse.json({ success: false, message: "Ticket not found" }, { status: 404 });
  }

  if (ticket.userId !== sessionUser.id) {
    return NextResponse.json({ success: false, message: "Unauthorized ticket access" }, { status: 403 });
  }

  // 3. Handle Feedback
  if (botFixed) {
    // User says the bot fixed it!
    updateTicketStatus(ticketId, "bot_fixed");
    // Also mark as resolved effectively, or just leave as bot_fixed which means resolved
    await notifyUserOfResolution(ticket, true);
    return NextResponse.json({ success: true, message: "Ticket resolved automatically. Thank you!" });
  } else {
    // User says the bot didn't fix it, escalate to human
    updateTicketStatus(ticketId, "needs_human");
    // Notify the support team so they see it
    await notifySupportTeam(ticket, false);
    return NextResponse.json({ success: true, message: "Escalated to human support. We will get back to you shortly." });
  }
}
