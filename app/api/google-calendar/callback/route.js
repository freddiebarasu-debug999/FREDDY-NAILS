import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");
  const origin = url.origin;
  if (error || !code) {
    return NextResponse.redirect(`${origin}/admin/calendar?error=${encodeURIComponent(error || "no_code")}`);
  }
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${origin}/api/google-calendar/callback`;
  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }).toString(),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      console.error("Google token exchange failed:", tokenData);
      return NextResponse.redirect(`${origin}/admin/calendar?error=token_exchange_failed`);
    }
    // Google ONLY returns refresh_token on a fresh consent grant.
    // If this is missing, the reconnect did not actually re-grant - do NOT overwrite the DB with nothing.
    if (!tokenData.refresh_token) {
      console.error("Google returned NO refresh_token - prompt=consent was not honoured");
      return NextResponse.redirect(`${origin}/admin/calendar?error=no_refresh_token`);
    }
    let email = "";
    try {
      const me = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const meJson = await me.json();
      email = meJson.email || "";
    } catch {}
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    // Replace any old connection - never keep two rows / an old revoked token
    await supabase.from("google_calendar_connections").delete().eq("provider", "google");
    const { error: upsertError } = await supabase.from("google_calendar_connections").insert({
      provider: "google",
      email,
      calendar_id: "primary",
      refresh_token: tokenData.refresh_token,
      updated_at: new Date().toISOString(),
    });
    if (upsertError) {
      console.error("Supabase insert failed:", upsertError);
      return NextResponse.redirect(`${origin}/admin/calendar?error=db_save_failed`);
    }
    return NextResponse.redirect(`${origin}/admin/calendar?connected=1`);
  } catch (e) {
    console.error("Google callback failed:", e);
    return NextResponse.redirect(`${origin}/admin/calendar?error=callback_failed`);
  }
}
