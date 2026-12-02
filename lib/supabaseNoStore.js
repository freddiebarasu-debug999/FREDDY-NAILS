// Server-side Supabase client that never serves old answers.
//
// Next.js keeps its own cache of server-side fetch() calls, and that cache
// survives new deployments. Without this, a database lookup made earlier
// (for example "no bookings on 8 December") could be served again later,
// even after a booking was made. That showed up as taken times still
// appearing free, and new offers not appearing.
//
// Every server route and server helper should create its Supabase client
// from this file instead of "@supabase/supabase-js".

import { createClient as baseCreateClient } from "@supabase/supabase-js";

function noStoreFetch(input, init = {}) {
  return fetch(input, { ...init, cache: "no-store" });
}

export function createClient(url, key, options = {}) {
  return baseCreateClient(url, key, {
    ...options,
    global: {
      ...(options.global || {}),
      fetch: noStoreFetch,
    },
  });
}
