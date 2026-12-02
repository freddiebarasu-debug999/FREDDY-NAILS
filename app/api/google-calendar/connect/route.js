import { NextResponse } from "next/server";

export async function GET(request) {
  const origin = new URL(request.url).origin;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${origin}/api/google-calendar/callback`;
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    redirect_uri: redirectUri,
    response_type: "code",
    // calendar = for availability, openid+email+profile = so Google lets us read the email for the DB row
    scope: "https://www.googleapis.com/auth/calendar openid email profile",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "false",
  });
  return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}
