// This old endpoint is switched off. It saved bookings without checking
// closed days or open slots. Clients book through /api/checkout instead.
export async function POST() {
  return Response.json(
    { error: "This booking method is no longer available. Please book at freddynails.co.za." },
    { status: 410 }
  );
}
