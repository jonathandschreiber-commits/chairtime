import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getBackendUrl } from "../../../../../lib/backend-url.js";

async function forward(request, { params }) {
  const token = (await cookies()).get("chairtime_token")?.value;
  if (!token) {
    return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  }

  const { shopSlug } = await params;
  const updating = request.method === "PATCH";
  const response = await fetch(
    `${getBackendUrl()}/api/shops/${encodeURIComponent(shopSlug)}/appointment-start-interval`,
    {
      method: request.method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(updating ? { "Content-Type": "application/json" } : {}),
      },
      body: updating ? await request.text() : undefined,
      cache: "no-store",
    },
  );

  const data = await response.json().catch(() => ({}));
  return NextResponse.json(data, { status: response.status });
}

export const GET = forward;
export const PATCH = forward;
