import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function pad(n) {
  return String(n).padStart(2, "0");
}
function toMinutes(t) {
  if (t == null) return null;
  if (typeof t === "number") return t;
  const s = String(t).trim();
  // "2026-12-08T16:30:00+02:00" or "16:30" or "16:30:00"
  const m = s.match(/T(\d{2}):(\d{2})/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  const parts = s.split(":").map(Number);
  if (parts.length >= 2 && !Number.isNaN(parts[0])) return parts[0] * 60 + parts[1];
  return null;
}
function fromMinutes(m) {
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}
function minutesFromDateTime(value, date) {
  if (!value) return null;
  const s = String(value);
  if (s.includes("T")) {
    // Use SAST wall-clock time, not UTC conversion, so 16:30+02:00 stays 16:30
    const m = s.match(/T(\d{2}):(\d{2})/);
    if (m) return Number(m[1]) * 60 + Number(m[2]);
    return null;
  }
  return toMinutes(s);
}

// Overlap with 5-minute gap: new [start, end) blocks if it touches
// [existingStart - 5, existingEnd + 5)
function overlaps(start, end, exStart, exEnd, gap = 5) {
  return start < exEnd + gap && end > exStart - gap;
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date");
    const duration = Math.max(5, parseInt(searchParams.get("duration") || "60", 10) || 60);
    if (!date) return NextResponse.json({ error: "date required" }, { status: 400 });

    const supabase = getSupabaseAdmin();

    // All candidate slots: 07:30 - 18:30 start, every 30 min.
    // A slot is only offered if slot + duration fits inside the day (last end 20:00).
    const allStartMinutes = [];
    for (let m = 7 * 60 + 30; m <= 18 * 60 + 30; m += 30) allStartMinutes.push(m);

    // ---- Collect blockers: [startMin, endMin, source] ----
    const blockers = [];
    const debug = { bookingsFound: 0, bookingsUsed: 0, timeSlotsFound: 0, googleEventsFound: 0, googleUsed: 0 };

    if (supabase) {
      // 1) bookings table - try common shapes, never crash if a column/table is missing
      // Shape A: date + start_time / end_time
      try {
        const { data, error } = await supabase
          .from("bookings")
          .select("id, date, start_time, end_time, booking_status, status")
          .eq("date", date);
        if (!error && Array.isArray(data)) {
          debug.bookingsFound += data.length;
          for (const b of data) {
            const status = String(b.booking_status || b.status || "").toLowerCase();
            if (status === "cancelled" || status === "canceled" || status === "declined") continue;
            const s = minutesFromDateTime(b.start_time, date);
            let e = minutesFromDateTime(b.end_time, date);
            if (s == null) continue;
            if (e == null) e = s + duration;
            blockers.push([s, e, "booking"]);
            debug.bookingsUsed++;
          }
        }
      } catch {}

      // Shape B: appointment_date / appointment_time, or created with start_time as full timestamp
      // Only run if Shape A found nothing, to avoid double-blocking the same booking.
      if (debug.bookingsUsed === 0) {
        try {
          const { data, error } = await supabase
            .from("bookings")
            .select("id, start_time, end_time, booking_status, status")
            .gte("start_time", `${date}T00:00:00`)
            .lt("start_time", `${date}T23:59:59`);
          if (!error && Array.isArray(data)) {
            for (const b of data) {
              const status = String(b.booking_status || b.status || "").toLowerCase();
              if (status === "cancelled" || status === "canceled" || status === "declined") continue;
              const s = minutesFromDateTime(b.start_time, date);
              let e = minutesFromDateTime(b.end_time, date);
              if (s == null) continue;
              if (e == null) e = s + duration;
              blockers.push([s, e, "booking-timestamp"]);
              debug.bookingsUsed++;
            }
            debug.bookingsFound += data.length;
          }
        } catch {}
      }

      // 2) time_slots / blocked slots table, if you have one
      for (const table of ["time_slots", "blocked_slots", "blocked_times"]) {
        try {
          const { data, error } = await supabase.from(table).select("*").eq("date", date);
          if (!error && Array.isArray(data) && data.length) {
            debug.timeSlotsFound += data.length;
            for (const row of data) {
              const s = minutesFromDateTime(row.start_time || row.time || row.slot, date);
              let e = minutesFromDateTime(row.end_time, date);
              if (s == null) continue;
              if (e == null) e = s + 30;
              // Only treat as blocker if it looks booked/blocked
              const flag = String(row.status || row.is_booked || row.available || "").toLowerCase();
              if (flag === "false" || flag === "booked" || flag === "blocked" || row.is_booked === true || row.available === false || !row.status) {
                blockers.push([s, e, table]);
              }
            }
          }
        } catch {}
      }
    }

    // 3) Google Calendar events for this day - this is the key fix for
    // bookings that exist in Google but not (or not yet) in Supabase.
    // It calls your own /api/google-calendar/events route server-side.
    try {
      const origin = new URL(req.url).origin;
      const res = await fetch(`${origin}/api/google-calendar/events?date=${encodeURIComponent(date)}`, {
        cache: "no-store",
      });
      const g = await res.json().catch(() => ({}));
      const events = g.events || g.items || [];
      if (Array.isArray(events)) {
        debug.googleEventsFound = events.length;
        for (const ev of events) {
          const s = minutesFromDateTime(ev.start?.dateTime || ev.start?.date, date);
          let e = minutesFromDateTime(ev.end?.dateTime || ev.end?.date, date);
          if (s == null) continue;
          if (e == null) e = s + duration;
          // Skip all-day events (they come through as date-only)
          if (!ev.start?.dateTime && ev.start?.date) continue;
          blockers.push([s, e, "google-calendar"]);
          debug.googleUsed++;
        }
      }
    } catch {}

    // ---- Build slots ----
    const allSlots = [];
    const availableTimes = [];
    for (const start of allStartMinutes) {
      const end = start + duration;
      // Don't offer slots that would run past closing (20:00)
      if (end > 20 * 60) {
        allSlots.push({ time: fromMinutes(start), available: false, reason: "past-closing" });
        continue;
      }
      const hit = blockers.find(([bs, be]) => overlaps(start, end, bs, be, 5));
      if (hit) {
        allSlots.push({ time: fromMinutes(start), available: false, reason: `blocked-by-${hit[2]}` });
      } else {
        allSlots.push({ time: fromMinutes(start), available: true, reason: "available" });
        availableTimes.push(fromMinutes(start));
      }
    }

    return NextResponse.json({
      date,
      duration,
      availableTimes,
      allSlots,
      blockers: blockers.map(([s, e, src]) => ({ start: fromMinutes(s), end: fromMinutes(e), source: src })),
      debug,
    });
  } catch (e) {
    console.error("availability error", e);
    return NextResponse.json({ error: e.message || "Availability failed" }, { status: 500 });
  }
}
