import { createClient } from "@supabase/supabase-js";

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  }
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function getGoogleAccessToken() {
  const supabaseAdmin = getSupabaseAdmin();
  const { data: connection, error } = await supabaseAdmin
    .from("google_calendar_connections")
    .select("calendar_id, refresh_token")
    .eq("provider", "google")
    .maybeSingle();
  if (error) {
    throw new Error(`Unable to load Google Calendar connection: ${error.message}`);
  }
  if (!connection?.refresh_token) {
    throw new Error("Google Calendar is not connected.");
  }
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET.");
  }
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: connection.refresh_token,
      grant_type: "refresh_token",
    }).toString(),
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.access_token) {
    console.error("Google access token refresh failed:", tokenData);
    throw new Error(
      tokenData?.error_description || tokenData?.error || "Unable to refresh Google Calendar access."
    );
  }
  return {
    accessToken: tokenData.access_token,
    calendarId: connection.calendar_id || "primary",
  };
}

function createSafeGoogleEventId(value) {
  const input = String(value);
  let output = "";
  for (let i = 0; i < input.length; i++) {
    output += input.charCodeAt(i).toString(16).padStart(2, "0");
  }
  return `f${output}`;
}

function buildEventId(appointmentId) {
  return createSafeGoogleEventId(`freddynails-${appointmentId}`);
}

function normalizeTime(value) {
  if (!value) return null;
  const text = String(value).trim();
  const match = text.match(/^(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!match) throw new Error(`Invalid appointment time: ${text}`);
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] || 0);
  if (hours > 23 || minutes > 59 || seconds > 59) {
    throw new Error(`Invalid appointment time: ${text}`);
  }
  return [
    String(hours).padStart(2, "0"),
    String(minutes).padStart(2, "0"),
    String(seconds).padStart(2, "0"),
  ].join(":");
}

function normalizeDate(value) {
  if (!value) return null;
  const text = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new Error(`Invalid appointment date: ${text}`);
  }
  return text;
}

const MAX_CLIENT_EVENTS = 4;

function buildClientEventId(appointmentId, clientNumber) {
  return createSafeGoogleEventId(`freddynails-${appointmentId}-client-${clientNumber}`);
}

async function loadClientRows(appointmentId) {
  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin
    .from("appointment_clients")
    .select("client_number, service_name, booking_date, start_time, end_time, booking_status")
    .eq("appointment_id", appointmentId)
    .order("client_number", { ascending: true });
  if (error) {
    console.error("Unable to load appointment clients for calendar:", error);
    return [];
  }
  return data || [];
}

function buildCalendarEvent(appointment, { id, clientRow = null, clientNumber = 1, clientTotal = 1 }) {
  const bookingDate = normalizeDate(clientRow?.booking_date || appointment.booking_date);
  const startTime = normalizeTime(clientRow?.start_time || appointment.start_time);
  const endTime = normalizeTime(clientRow?.end_time || appointment.end_time);
  if (!bookingDate || !startTime || !endTime) {
    throw new Error("Appointment is missing booking date or start/end time.");
  }
  const isMulti = clientTotal > 1;
  const serviceText = clientRow?.service_name || appointment.service_name || "—";
  const customerName = appointment.customer_name;
  return {
    id,
    summary: isMulti
      ? `Freddy Nails — ${customerName} (Client ${clientNumber} of ${clientTotal})`
      : `Freddy Nails — ${customerName}`,
    description: [
      "FREDDY NAILS",
      "",
      `Client: ${customerName}`,
      isMulti ? `Client ${clientNumber} of ${clientTotal} in this booking` : null,
      `Phone: ${appointment.customer_phone || "—"}`,
      `Email: ${appointment.customer_email || "—"}`,
      `Service: ${serviceText}`,
      `Clients in booking: ${clientTotal}`,
      isMulti ? `Deposit (whole booking): R${appointment.deposit_amount || 0}` : `Deposit: R${appointment.deposit_amount || 0}`,
      "Payment status: Paid",
      `Booking status: ${appointment.booking_status || "Confirmed"}`,
      `Booking ID: ${appointment.id}`,
      appointment.notes ? `Notes: ${appointment.notes}` : null,
      "",
      "Booked through freddynails.co.za",
    ].filter(Boolean).join("\n"),
    start: { dateTime: `${bookingDate}T${startTime}`, timeZone: "Africa/Johannesburg" },
    end: { dateTime: `${bookingDate}T${endTime}`, timeZone: "Africa/Johannesburg" },
    reminders: { useDefault: true },
  };
}

async function readJsonSafely(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
}

async function insertGoogleEvent(accessToken, calendarId, event) {
  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(event),
    }
  );
  const data = await readJsonSafely(response);
  if (response.status === 409) {
    const updateResponse = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(event.id)}`,
      {
        method: "PUT",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...event, status: "confirmed" }),
      }
    );
    if (!updateResponse.ok) {
      const updateData = await readJsonSafely(updateResponse);
      console.error("Google Calendar event update failed:", {
        status: updateResponse.status,
        response: updateData,
        eventId: event.id,
      });
      throw new Error(updateData?.error?.message || `Google Calendar returned HTTP ${updateResponse.status}.`);
    }
    return { eventId: event.id, alreadyExists: true };
  }
  if (!response.ok) {
    console.error("Google Calendar event creation failed:", { status: response.status, response: data, eventId: event.id });
    throw new Error(
      data?.error?.message || data?.error?.errors?.[0]?.message || `Google Calendar returned HTTP ${response.status}.`
    );
  }
  if (!data?.id) {
    throw new Error("Google Calendar created the event but returned no event ID.");
  }
  return { eventId: data.id, alreadyExists: false };
}

async function deleteGoogleEventById(accessToken, calendarId, eventId) {
  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (response.ok || response.status === 404 || response.status === 410) return;
  const data = await readJsonSafely(response);
  console.error("Google Calendar event deletion failed:", { eventId, response: data });
  throw new Error(data?.error?.message || "Unable to delete Google Calendar event.");
}

export async function createGoogleCalendarEvent(appointment) {
  const supabaseAdmin = getSupabaseAdmin();
  if (appointment.google_event_id) {
    console.log("Google Calendar event already exists:", appointment.google_event_id);
    return { success: true, eventId: appointment.google_event_id, alreadyExists: true };
  }
  const clientRows = await loadClientRows(appointment.id);
  const isMulti = clientRows.length > 1;
  const { accessToken, calendarId } = await getGoogleAccessToken();
  const results = [];
  const failures = [];
  if (!isMulti) {
    const event = buildCalendarEvent(appointment, {
      id: buildEventId(appointment.id),
      clientRow: clientRows[0] || null,
      clientNumber: 1,
      clientTotal: 1,
    });
    results.push(await insertGoogleEvent(accessToken, calendarId, event));
  } else {
    try {
      await deleteGoogleEventById(accessToken, calendarId, buildEventId(appointment.id));
    } catch (legacyError) {
      console.error("Could not remove old combined event:", legacyError);
    }
    const total = Math.min(clientRows.length, MAX_CLIENT_EVENTS);
    for (let i = 0; i < total; i++) {
      const row = clientRows[i];
      const clientNumber = Number(row.client_number) || i + 1;
      try {
        const event = buildCalendarEvent(appointment, {
          id: buildClientEventId(appointment.id, clientNumber),
          clientRow: row,
          clientNumber,
          clientTotal: total,
        });
        results.push(await insertGoogleEvent(accessToken, calendarId, event));
      } catch (clientError) {
        failures.push(`Client ${clientNumber}: ${clientError?.message || clientError}`);
      }
    }
  }
  if (failures.length) {
    throw new Error(`Some calendar events could not be created. ${failures.join(" | ")}`);
  }
  const firstEventId = results[0].eventId;
  const { error: saveError } = await supabaseAdmin
    .from("appointments")
    .update({ google_event_id: firstEventId })
    .eq("id", appointment.id);
  if (saveError) {
    throw new Error(`Calendar event was created, but its ID could not be saved: ${saveError.message}`);
  }
  console.log("Google Calendar events ready:", results.map((r) => r.eventId));
  return {
    success: true,
    eventId: firstEventId,
    eventIds: results.map((r) => r.eventId),
    alreadyExists: results.every((r) => r.alreadyExists),
  };
}

export async function deleteGoogleCalendarEvent(appointment) {
  const supabaseAdmin = getSupabaseAdmin();
  if (!appointment?.google_event_id) {
    return { success: true, deleted: false };
  }
  const clientRows = await loadClientRows(appointment.id);
  const eventIds = new Set([appointment.google_event_id, buildEventId(appointment.id)]);
  const clientTotal = Math.min(Math.max(clientRows.length, Number(appointment.client_count) || 1), MAX_CLIENT_EVENTS);
  if (clientTotal > 1) {
    for (let n = 1; n <= clientTotal; n++) {
      eventIds.add(buildClientEventId(appointment.id, n));
    }
  }
  const { accessToken, calendarId } = await getGoogleAccessToken();
  const failures = [];
  for (const eventId of eventIds) {
    try {
      await deleteGoogleEventById(accessToken, calendarId, eventId);
    } catch (deleteError) {
      failures.push(deleteError?.message || String(deleteError));
    }
  }
  if (failures.length) {
    throw new Error(failures.join(" | "));
  }
  const { error } = await supabaseAdmin
    .from("appointments")
    .update({ google_event_id: null })
    .eq("id", appointment.id);
  if (error) {
    throw new Error(`Google Calendar events were deleted, but the appointment could not be updated: ${error.message}`);
  }
  console.log("Google Calendar events deleted:", [...eventIds]);
  return { success: true, deleted: true };
}

export async function findGoogleCalendarEventId(text) {
  const { accessToken, calendarId } = await getGoogleAccessToken();
  const clientRows = await loadClientRows(text);
  const expected = Math.min(Math.max(clientRows.length, 1), MAX_CLIENT_EVENTS);
  const response = await fetch(
    "https://www.googleapis.com/calendar/v3/calendars/" +
      encodeURIComponent(calendarId) +
      "/events?singleEvents=true&maxResults=10&q=" +
      encodeURIComponent(text),
    { headers: { Authorization: "Bearer " + accessToken } }
  );
  if (!response.ok) {
    throw new Error("Google Calendar search failed: " + response.status + " " + (await response.text()));
  }
  const data = await response.json();
  const found = (data.items || []).filter((e) => e.status !== "cancelled");
  if (found.length < expected) return null;
  return found[0] ? found[0].id : null;
}

/*
 * Returns busy ranges from the connected Google Calendar for every day in
 * [fromDate, toDate] (inclusive, YYYY-MM-DD).
 *
 * Shape matches busyTimes: { "YYYY-MM-DD": [{ start, end }] }
 * with start/end in minutes from midnight (Africa/Johannesburg).
 *
 * FIX: Uses Events List instead of FreeBusy.
 * FreeBusy was returning opaque 401 Invalid Credentials even with a valid,
 * calendar-scoped token. Events List uses the same token/scope, but returns
 * the actual events, so a bad calendar ID or missing API shows up clearly.
 */
export async function getGoogleCalendarBusyByDate(fromDate, toDate) {
  try {
    const { accessToken, calendarId } = await getGoogleAccessToken();
    const timeMin = `${fromDate}T00:00:00+02:00`;
    const end = new Date(`${toDate}T12:00:00+02:00`);
    end.setDate(end.getDate() + 1);
    const y = end.getFullYear();
    const m = String(end.getMonth() + 1).padStart(2, "0");
    const d = String(end.getDate()).padStart(2, "0");
    const timeMax = `${y}-${m}-${d}T00:00:00+02:00`;

    const url =
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events` +
      `?singleEvents=true&orderBy=startTime&maxResults=2500` +
      `&timeMin=${encodeURIComponent(timeMin)}` +
      `&timeMax=${encodeURIComponent(timeMax)}` +
      `&timeZone=${encodeURIComponent("Africa/Johannesburg")}`;

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      const text = await response.text();
      console.error("Google Calendar events.list failed:", response.status, text);
      throw new Error(`Google Calendar events list failed (HTTP ${response.status}).`);
    }

    const data = await response.json();
    const byDate = {};

    for (const ev of data.items || []) {
      if (!ev || ev.status === "cancelled") continue;
      const startRaw = ev.start?.dateTime || ev.start?.date;
      const endRaw = ev.end?.dateTime || ev.end?.date;
      if (!startRaw || !endRaw) continue;

      // All-day event (date only) = block the whole day
      if (!ev.start?.dateTime) {
        const dateKey = String(startRaw).slice(0, 10);
        (byDate[dateKey] ||= []).push({ start: 0, end: 24 * 60, fromGoogle: true });
        continue;
      }

      const startMs = Date.parse(startRaw);
      const endMs = Date.parse(endRaw);
      if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) continue;

      let cursor = startMs;
      while (cursor < endMs) {
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Africa/Johannesburg",
          year: "numeric", month: "2-digit", day: "2-digit",
          hour: "2-digit", minute: "2-digit", hourCycle: "h23",
        }).formatToParts(new Date(cursor));
        const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
        const dateKey = `${map.year}-${map.month}-${map.day}`;
        const dayStartMinutes = Number(map.hour) * 60 + Number(map.minute);

        const nextMidnightLocal = new Date(`${dateKey}T00:00:00+02:00`);
        nextMidnightLocal.setDate(nextMidnightLocal.getDate() + 1);
        const dayEndMs = Math.min(endMs, nextMidnightLocal.getTime());

        const endParts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Africa/Johannesburg",
          hour: "2-digit", minute: "2-digit", hourCycle: "h23",
        }).formatToParts(new Date(dayEndMs));
        const endMap = Object.fromEntries(endParts.map((p) => [p.type, p.value]));
        let dayEndMinutes = Number(endMap.hour) * 60 + Number(endMap.minute);
        if (dayEndMinutes === 0 && dayEndMs > cursor) dayEndMinutes = 24 * 60;

        if (dayEndMinutes > dayStartMinutes) {
          (byDate[dateKey] ||= []).push({ start: dayStartMinutes, end: dayEndMinutes, fromGoogle: true });
        }
        cursor = dayEndMs;
        if (cursor <= startMs) break;
      }
    }

    return byDate;
  } catch (error) {
    console.error("Google Calendar busy lookup failed:", error?.message || error);
    throw new Error(error?.message || "Google Calendar availability could not be checked.");
  }
}
