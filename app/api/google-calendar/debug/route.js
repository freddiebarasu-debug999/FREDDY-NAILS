import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET() {
  try {
    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const { data: conn, error } = await supabase
      .from("google_calendar_connections")
      .select("email, calendar_id, refresh_token, updated_at")
      .eq("provider", "google")
      .maybeSingle();

    if (error || !conn?.refresh_token) {
      return NextResponse.json({ ok: false, step: "load-connection", error: error?.message || "no refresh_token in DB" });
    }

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

    if (!tokenRes.ok || !tokenData.access_token) {
      return NextResponse.json({ ok: false, step: "refresh", status: tokenRes.status, error: tokenData.error, error_description: tokenData.error_description, db_email: conn.email, db_updated_at: conn.updated_at });
    }

    const infoRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(tokenData.access_token)}`);
    const info = await infoRes.json();

    const calRes = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const calBody = await calRes.json().catch(() => ({}));

    return NextResponse.json({
      ok: true,
      db_email: conn.email,
      db_calendar_id: conn.calendar_id,
      db_updated_at: conn.updated_at,
      tokeninfo_scope: info.scope || null,
      tokeninfo_expires_in: info.expires_in ?? null,
      calendar_primary_status: calRes.status,
      calendar_primary_error: calBody?.error?.message || null,
      calendar_primary_summary: calBody?.summary || null,
    });
  } catch (e) {
    return NextResponse.json({ ok: false, step: "exception", error: e?.message || String(e) }, { status: 500 });
  }
}
