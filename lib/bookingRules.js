// Freddy Nails working rules. Change a number here and it applies everywhere
// (the calendar, the time slots and the final booking check).

export const OPEN_MINUTES = 5 * 60 + 30; // 05:30 (first start time)
export const CLOSE_MINUTES = 20 * 60 + 30; // 20:30 (last start time)
export const SLOT_INTERVAL = 30; // start times every 30 minutes
export const BUFFER_MINUTES = 0; // no gap: appointments can run back to back
export const MAX_CLIENTS_PER_DAY = 7; // a day is "full" after this many clients

// Appointments may run back to back: one can start exactly when another
// finishes. (BUFFER_MINUTES is 0. Raise it to leave a gap after bookings.)
export function clashesWithBuffer(start, end, booked) {
  return booked.some(
    (b) => start < b.end + BUFFER_MINUTES && end > b.start
  );
}

// Explain why a proposed slot clashes with an existing booking.
// "gap" = the proposed start is in the gap after a booking (only if BUFFER_MINUTES > 0).
// "taken" = the proposed start falls during an existing booking.
// "overrun" = the proposed appointment runs into an existing booking.
export function explainClash(start, end, booked) {
  const clash = booked.find(
    (b) => start < b.end + BUFFER_MINUTES && end > b.start
  );
  if (!clash) return null;
  if (start >= clash.end && start < clash.end + BUFFER_MINUTES) return "gap";
  if (start >= clash.start && start < clash.end) return "taken";
  return "overrun";
}
