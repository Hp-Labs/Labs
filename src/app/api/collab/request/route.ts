import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getDb, logSecurityEvent } from "@/lib/db";
import { consumeRateLimit } from "@/lib/services/rateLimiter";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") || "unknown";
    if (!consumeRateLimit(`collab_req_ip_${ip}`, 5, 60 * 60 * 1000)) {
      return NextResponse.json(
        { success: false, message: "Too many requests submitted from this IP. Please try again later." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const applicantType = body?.applicantType === "institute" ? "institute" : body?.applicantType === "college" ? "college" : null;
    const fullName = String(body?.fullName ?? "").trim().slice(0, 120);
    const email = String(body?.email ?? "").trim().toLowerCase().slice(0, 180);
    const phone = String(body?.phone ?? "").trim().slice(0, 30);
    const organizationName = String(body?.organizationName ?? "").trim().slice(0, 160);
    const collegeEmail = String(body?.collegeEmail ?? "").trim().toLowerCase().slice(0, 180) || null;
    const rollNumber = String(body?.rollNumber ?? "").trim().slice(0, 80) || null;
    const departmentYear = String(body?.departmentYear ?? "").trim().slice(0, 100) || null;
    const instituteStudentId = String(body?.instituteStudentId ?? "").trim().slice(0, 80) || null;
    const instituteBatch = String(body?.instituteBatch ?? "").trim().slice(0, 100) || null;
    const instituteRegEmail = String(body?.instituteRegEmail ?? "").trim().toLowerCase().slice(0, 180) || null;
    const address = String(body?.address ?? "").trim().slice(0, 400);
    const notes = String(body?.notes ?? "").trim().slice(0, 500) || null;

    if (!applicantType) {
      return NextResponse.json({ success: false, message: "Please select College Student or Institute Student." }, { status: 400 });
    }
    if (!fullName || !email || !EMAIL_RE.test(email) || !phone || phone.length < 7 || !organizationName || !address) {
      return NextResponse.json(
        { success: false, message: "Full Name, valid Email, Phone, College/Institute Name, and Address are required." },
        { status: 400 }
      );
    }
    if (applicantType === "college" && !rollNumber) {
      return NextResponse.json(
        { success: false, message: "Roll Number / Student ID is required for college students." },
        { status: 400 }
      );
    }
    if (applicantType === "institute" && !instituteStudentId && !instituteRegEmail) {
      return NextResponse.json(
        { success: false, message: "Please provide your Institute Student ID or the email registered with your institute." },
        { status: 400 }
      );
    }
    if (collegeEmail && !EMAIL_RE.test(collegeEmail)) {
      return NextResponse.json({ success: false, message: "College email format is invalid." }, { status: 400 });
    }
    if (instituteRegEmail && !EMAIL_RE.test(instituteRegEmail)) {
      return NextResponse.json({ success: false, message: "Institute registered email format is invalid." }, { status: 400 });
    }

    if (!consumeRateLimit(`collab_req_email_${email}`, 2, 24 * 60 * 60 * 1000)) {
      return NextResponse.json(
        { success: false, message: "A request for this email was already submitted recently. Please wait for verification." },
        { status: 429 }
      );
    }

    const db = getDb();
    const existingPending = db
      .prepare("SELECT id FROM collab_requests WHERE LOWER(email) = ? AND status = 'PENDING' LIMIT 1")
      .get(email) as { id: string } | undefined;
    if (existingPending) {
      return NextResponse.json(
        {
          success: false,
          message: `You already have a pending request (${existingPending.id}). Our team will verify and email your code once confirmed.`,
        },
        { status: 409 }
      );
    }

    const id = `colreq_${crypto.randomBytes(8).toString("hex")}`;
    const now = Date.now();
    db.prepare(`
      INSERT INTO collab_requests (
        id, applicant_type, full_name, email, phone, organization_name,
        college_email, roll_number, department_year,
        institute_student_id, institute_batch, institute_reg_email,
        address, notes, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
    `).run(
      id,
      applicantType,
      fullName,
      email,
      phone,
      organizationName,
      collegeEmail,
      rollNumber,
      departmentYear,
      instituteStudentId,
      instituteBatch,
      instituteRegEmail,
      address,
      notes,
      now,
      now
    );

    logSecurityEvent({
      eventType: "collab_request_submitted",
      ip,
      details: { requestId: id, applicantType, organizationName, email },
      severity: "info",
    });

    return NextResponse.json({
      success: true,
      requestId: id,
      message:
        "Request submitted! Our team will manually verify your details with your college/institute and send your PRO activation code to your email.",
    });
  } catch (err) {
    console.error("[collab/request] error:", err);
    return NextResponse.json({ success: false, message: "Failed to submit request." }, { status: 500 });
  }
}
