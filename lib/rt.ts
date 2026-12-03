import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://localhost",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "missing",
  { realtime: { params: { eventsPerSecond: 20 } } }
);

export const roomChannel = (code: string, id: string) =>
  supabase.channel(`room:${code}`, {
    config: { broadcast: { self: false }, presence: { key: id } },
  });
