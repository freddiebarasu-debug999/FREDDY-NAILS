import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabaseNoStore";
import { getBusyForDate, getBusyByDate } from "@/lib/busyTimes";
import { calculateAvailabilitySlots } from "@/lib/availabilitySlots";

export async function GET(request) {
  const date = new URL(request.url).searchParams.get("date") || "2026-12-08";
  const duration = 90;
  try {
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    let busyForDate = null; let busyForDateError = null;
    try { busyForDate = await getBusyForDate(supabase, date); } catch (e) { busyForDateError = e?.message || String(e); }
    let busyByDate = null; let busyByDateError = null;
    try { busyByDate = await getBusyByDate(supabase, date, date); } catch (e) { busyByDateError = e?.message || String(e); }
    let slotsResult = null; let slotsError = null;
    try {
      slotsResult = calculateAvailabilitySlots({ date, duration, bookings: busyForDate || [], blockedRanges: [], today: "2000-01-01", nowMinutes: 0 });
    } catch (e) { slotsError = e?.message || String(e); }
    const slot1630 = (slotsResult?.slots || []).find((s) => s.time === "16:30") || null;
    return NextResponse.json({ date, busyForDate, busyForDateError, busyByDate, busyByDateError, slot1630, slotsError, allSlotsCount: (slotsResult?.slots || []).length });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e?.message || String(e) }, { status: 500 });
  }
}
