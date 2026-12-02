import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getGoogleCalendarBusyByDate } from "@/lib/google-calendar";

export async function GET(request) {
  const date = new URL(request.url).searchParams.get("date") || "2026-12-08";
  try {
    // 1. What does the LIB function (the one availability uses) return?
    let libResult = null;
    let libError = null;
    try {
      libResult = await getGoogleCalendarBusyByDate(date, date);
    } catch (e) {
      libError = e?.message || String(e);
    }
    // 2. What does a DIRECT fetch (the one that worked before) return?
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: conn } = await supabase.from("google_calendar_connections").select("refresh_token").eq("provider", "google").maybeSingle();
    let directResult = null;
    let directError = null;
    try {
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, refresh_token: conn.refresh_token, grant_type: "refresh_token" }).toString(),
      });
      const tokenData = await tokenRes.json();
      const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(date + "T00:00:00+02:00")}&timeMax=${encodeURIComponent(date + "T23:59:59+02:00")}&singleEvents=true&orderBy=startTime&maxResults=50`;
      const evRes = await fetch(url, { headers: { Authorization: `Bearer ${tokenData.access_token}` } });
      const evData = await evRes.json();
      directResult = { status: evRes.status, count: (evData.items || []).length, items: (evData.items || []).map((e) => ({ summary: e.summary, start: e.start?.dateTime, end: e.end?.dateTime, status: e.status })) };
    } catch (e) { directError = e?.message || String(e); }
    return NextResponse.json({ date, libResult, libError, directResult, directError });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e?.message || String(e) }, { status: 500 });
  }
}
