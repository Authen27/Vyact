// One-shot Learn library seeder: RETIRED. It upserted every published lesson into content_items with the
// service role, from a copy pinned to an old commit, and any valid JWT (the public anon key included) could
// call it. Kept as an inert stub because the platform cannot delete a function, and kept in the repo so the
// Deploy loop owns it and a manual redeploy cannot bring the old body back.
Deno.serve(() =>
  new Response(
    JSON.stringify({ ok: false, retired: true, note: 'seed-evergreen-cards is retired; it no longer touches the database.' }),
    { status: 410, headers: { 'content-type': 'application/json' } },
  )
);
