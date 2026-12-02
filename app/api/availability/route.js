export const dynamic = "force-dynamic";

import { createClient } from "@/lib/supabaseNoStore";
import { calculateAvailabilitySlots } from "@/lib/availabilitySlots";
import { isClosedDate } from "@/lib/closedDates";
import { getBusyForDate } from "@/lib/busyTimes";
import { getBlockedRangesForDate } from "@/lib/blockedTimes";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);


// ---- Troubleshooting helper (only used when the address ends in &debug=1)
function hostOf(value) {
  if (!value) return "not set";
  try {
    return new URL(value).host;
  } catch {
    return "invalid";
  }
}

async function countRows(table, narrow) {
  try {
    let query = supabase.from(table).select("*", { count: "exact", head: true });
    if (narrow) query = narrow(query);
    const { count, error } = await query;
    return error ? `error: ${error.message}` : count;
  } catch (e) {
    return `error: ${e?.message || e}`;
  }
}

async function buildAvailabilityDebug(date, bookedClients, blockedRanges) {
  // 1) Same lookup the page uses, but on a brand-new connection.
  let freshConnection = null;
  try {
    const fresh = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const rows = await getBusyForDate(fresh, date);
    freshConnection = { bookingsFound: rows.length, bookings: rows.map((b) => ({ start: b.start, end: b.end })) };
  } catch (e) {
    freshConnection = { error: String(e?.message || e) };
  }

  // 2) Plain read of the raw rows for the date (statuses and times only).
  let rawClientRows = null;
  try {
    const { data, error } = await supabase
      .from("appointment_clients")
      .select("booking_status, start_time, end_time")
      .eq("booking_date", date);
    rawClientRows = error ? { error: error.message } : data;
  } catch (e) {
    rawClientRows = { error: String(e?.message || e) };
  }

  let rawParentRows = null;
  try {
    const { data, error } = await supabase
      .from("appointments")
      .select("booking_status, payment_status, start_time, end_time")
      .eq("booking_date", date);
    rawParentRows = error ? { error: error.message } : data;
  } catch (e) {
    rawParentRows = { error: String(e?.message || e) };
  }

  let rawBlockedRows = null;
  try {
    const { data, error } = await supabase
      .from("blocked_times")
      .select("start_time, end_time")
      .eq("block_date", date);
    rawBlockedRows = error ? { error: error.message } : data;
  } catch (e) {
    rawBlockedRows = { error: String(e?.message || e) };
  }

  return {
    build: "availability-debug-v3",
    date,
    supabaseHost: hostOf(process.env.SUPABASE_URL),
    publicSupabaseHost: hostOf(process.env.NEXT_PUBLIC_SUPABASE_URL),
    pageLookup: {
      bookingsFound: (bookedClients || []).length,
      bookings: (bookedClients || []).map((b) => ({ start: b.start, end: b.end })),
      blockedRangesFound: (blockedRanges || []).length,
    },
    freshConnectionLookup: freshConnection,
    rawClientRows,
    rawParentRows,
    rawBlockedRows,
    counts: {
      appointments_total: await countRows("appointments"),
      appointment_clients_total: await countRows("appointment_clients"),
      appointment_clients_on_requested_date: await countRows("appointment_clients", (q) => q.eq("booking_date", date)),
      blocked_times_on_requested_date: await countRows("blocked_times", (q) => q.eq("block_date", date)),
    },
  };
}

function saDateTimeParts() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Johannesburg",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return {
    date: `${value.year}-${value.month}-${value.day}`,
    minutes: Number(value.hour) * 60 + Number(value.minute),
  };
}

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const date = url.searchParams.get("date");
    const durationParam = url.searchParams.get("duration");
    const duration = Number(durationParam);

    if (!date) {
      return Response.json({ error: "Booking date is required." }, { status: 400 });
    }
    if (!Number.isFinite(duration) || duration <= 0) {
      return Response.json({ error: "Valid appointment duration is required." }, { status: 400 });
    }

    const requestedDate = new Date(`${date}T12:00:00`);
    if (Number.isNaN(requestedDate.getTime())) {
      return Response.json({ error: "Invalid booking date." }, { status: 400 });
    }

    // Sunday is closed.
    if (requestedDate.getDay() === 0) {
      return Response.json({ date, availableTimes: [], allSlots: [] });
    }

    // Days the owner has marked as closed.
    if (await isClosedDate(supabase, date)) {
      return Response.json({ date, availableTimes: [], allSlots: [] });
    }

    // Release expired pending parent bookings.
    const now = new Date().toISOString();
    const { data: expiredAppointments, error: expiredLookupError } = await supabase
      .from("appointments")
      .select("id")
      .eq("booking_status", "pending")
      .not("expires_at", "is", null)
      .lt("expires_at", now);

    if (expiredLookupError) {
      console.error("Expired booking lookup error:", expiredLookupError);
    }

    const expiredIds = (expiredAppointments || []).map((appointment) => appointment.id);

    if (expiredIds.length > 0) {
      const { error: expireParentError } = await supabase
        .from("appointments")
        .update({ booking_status: "cancelled" })
        .in("id", expiredIds);
      if (expireParentError) console.error("Expired parent booking update error:", expireParentError);

      const { error: expireClientError } = await supabase
        .from("appointment_clients")
        .update({ booking_status: "cancelled" })
        .in("appointment_id", expiredIds)
        .eq("booking_status", "pending");
      if (expireClientError) console.error("Expired client booking update error:", expireClientError);
    }

    // Get all active bookings for this date.
    // This ALREADY includes Google Calendar via lib/busyTimes.js ->
    // lib/google-calendar.js (OAuth, google_calendar_connections table).
    // Do NOT add a second service-account Google check here.
    let bookedClients = [];
    let bookedClientsError = null;
    try {
      bookedClients = await getBusyForDate(supabase, date);
    } catch (lookupError) {
      bookedClientsError = lookupError;
    }

    if (bookedClientsError) {
      console.error("Availability lookup error:", bookedClientsError);
      return Response.json({ error: "Unable to load availability." }, { status: 500 });
    }

    // Owner-blocked time ranges.
    const blockedRanges = await getBlockedRangesForDate(supabase, date);

    const localNow = saDateTimeParts();
    const { slots: allSlots, availableTimes } = calculateAvailabilitySlots({
      date,
      duration,
      bookings: bookedClients || [],
      blockedRanges,
      today: localNow.date,
      nowMinutes: localNow.minutes,
    });

    // Troubleshooting: add &debug=1 to the address to see what the server
    // can read from the database (counts and times only, no names).
    const debug =
      url.searchParams.get("debug") === "1"
        ? await buildAvailabilityDebug(date, bookedClients, blockedRanges)
        : undefined;

    return Response.json({ date, availableTimes, allSlots, ...(debug ? { debug } : {}) });
  } catch (error) {
    console.error("Availability API error:", error);
    return Response.json({ error: "Something went wrong loading availability." }, { status: 500 });
  }
}
