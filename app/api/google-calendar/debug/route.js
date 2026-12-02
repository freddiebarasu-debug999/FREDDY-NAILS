import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET(request) {
  const date = new URL(request.url).searchParams.get("date") || "2026-12-08";
  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
  const { data: conn } = await supabase
    .from("google_calendar_connections")
    .select("email, calendar_id, refresh_token")
    .eq("provider", "google")
    .maybeSingle();
  if (!conn?.refresh_token) return NextResponse.json({ ok: false, step: "no-token" });

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: conn.refresh_token,
      grant_type: "refresh_token",
    }).toString(),
  });
  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) return NextResponse.json({ ok: false, step: "refresh", error: tokenData.error });

  // Query the whole day in SAST (UTC+2) - same day the booking page uses
  const timeMin = `${date}T00:00:00+02:00`;
  const timeMax = `${date}T23:59:59+02:00`;
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&singleEvents=true&orderBy=startTime&maxResults=50`;
  const evRes = await fetch(url, { headers: { Authorization: `Bearer ${tokenData.access_token}` } });
  const evData = await evRes.json();

  return NextResponse.json({
    ok: true,
    db_email: conn.email,
    queried: { calendar: "primary", timeMin, timeMax },
    events_list_status: evRes.status,
    events_found: (evData.items || []).length,
    events: (evData.items || []).map((e) => ({
      summary: e.summary || "(no title)",
      start: e.start?.dateTime || e.start?.date || null,
      end: e.end?.dateTime || e.end?.date || null,
      status: e.status || null,
      calendar: e.organizer?.email || null,
    })),
    raw_error: evData.error?.message || null,
  });
}
