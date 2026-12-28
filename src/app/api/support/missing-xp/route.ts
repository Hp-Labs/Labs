import { NextResponse } from "next/server";

// XP has been permanently removed from HpLabs. Progress is tracked strictly via verified findings and Protection %.
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      disabled: true,
      xpAwarded: 0,
      message: "XP rewards have been removed from HpLabs. Please check /findings and /protection for your verified Protection %.",
    },
    { status: 410 }
  );
}
