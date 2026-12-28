import { NextResponse } from "next/server";

// Daily XP rewards have been disabled across HpLabs.
export async function GET() {
  return NextResponse.json({ available: false, disabled: true });
}

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      disabled: true,
      xpAdded: 0,
      message: "Daily XP rewards have been removed. Progress is tracked strictly by verified findings and Protection %.",
    },
    { status: 410 }
  );
}
