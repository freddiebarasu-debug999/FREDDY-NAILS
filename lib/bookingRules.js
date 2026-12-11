// Freddy Nails working rules. Change a number here and it applies everywhere
// (the calendar, the time slots and the final booking check).

export const OPEN_MINUTES = 5 * 60 + 30; // 05:30
export const CLOSE_MINUTES = 20 * 60 + 30; // 20:30
export const SLOT_INTERVAL = 30; // start times every 30 minutes
export const BUFFER_MINUTES = 0; // no gap — clients book back-to-back
export const MAX_CLIENTS_PER_DAY = 7; // a day is "full" after this many clients

// True when the proposed window overlaps an existing booking.
// With BUFFER_MINUTES = 0, back-to-back (end of one === start of next) is allowed.
export function clashesWithBuffer(start, end, booked) {
  return booked.some(
    (b) => start < b.end + BUFFER_MINUTES && end > b.start
  );
}

// Explain why a proposed slot clashes with an existing booking.
// "gap" = only used when BUFFER_MINUTES > 0 and the start sits in the gap after a booking.
// "taken" = the proposed start falls during an existing booking.
// "overrun" = the proposed appointment runs into an existing booking.
export function explainClash(start, end, booked) {
  const clash = booked.find(
    (b) => start < b.end + BUFFER_MINUTES && end > b.start
  );
  if (!clash) return null;
  if (BUFFER_MINUTES > 0 && start >= clash.end && start < clash.end + BUFFER_MINUTES) {
    return "gap";
  }
  if (start >= clash.start && start < clash.end) return "taken";
  return "overrun";
}
