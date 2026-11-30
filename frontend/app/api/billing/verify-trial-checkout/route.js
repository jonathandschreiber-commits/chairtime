import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function POST(request) {
  const token = (await cookies()).get("chairtime_token")?.value;
  if (!token) return NextResponse.json({}, { status: 401 });

  try {
    const { session_id: sessionId } = await request.json();
    if (typeof sessionId !== "string" || !/^cs_live_[a-zA-Z0-9_]{1,247}$/.test(sessionId)) {
      return NextResponse.json({}, { status: 400 });
    }

    const apiUrl = process.env.CHAIRTIME_API_URL.replace(/\/+$/, "");
    const response = await fetch(`${apiUrl}/api/billing/verify-trial-checkout`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ session_id: sessionId }),
      cache: "no-store",
    });
    if (!response.ok) return NextResponse.json({}, { status: response.status });
    const { event_id: eventId } = await response.json();
    return NextResponse.json({ event_id: eventId });
  } catch {
    return NextResponse.json({}, { status: 502 });
  }
}
