import { createApiClient } from "./api-client";
import { apiOrigin, demoMode, supabase } from "./supabase";
import type { Entry, Person, SaveResult } from "./contracts";
import { demoApi, demoEntry, demoPeople, saveDemoEntry } from "./demo";

const liveApi = supabase ? createApiClient(apiOrigin, supabase.auth) : null;
export function api<T>(
  path: string,
  owner: string,
  init?: RequestInit,
): Promise<T> {
  if (demoMode) return demoApi<T>(path, init);
  if (!liveApi)
    return Promise.reject(new Error("No se pudo conectar con LumaDiary."));
  return liveApi<T>(path, owner, init);
}
export function post<T>(
  path: string,
  owner: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<T> {
  return api<T>(path, owner, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}
export async function readEntry(
  date: string,
  owner: string,
  signal: AbortSignal,
): Promise<Entry | null> {
  if (demoMode) return demoEntry(date);
  const { data, error } = await supabase!
    .from("diary_entries")
    .select(
      "id,user_id,date,content,created_at,updated_at,mentioned_people,happiness,tranquility,neutral,stress,sadness",
    )
    .eq("user_id", owner)
    .eq("date", date)
    .abortSignal(signal)
    .maybeSingle();
  if (error)
    throw new Error("No se pudo cargar la entrada. Puedes reintentar.");
  return data as Entry | null;
}
export async function readMonth(
  month: string,
  owner: string,
  signal: AbortSignal,
): Promise<string[]> {
  if (demoMode) return [demoEntry()!.date];
  const d = new Date(`${month}-01T12:00:00`);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const { data, error } = await supabase!
    .from("diary_entries")
    .select("date")
    .eq("user_id", owner)
    .gte("date", `${month}-01`)
    .lte("date", `${month}-${end}`)
    .abortSignal(signal);
  if (error) throw new Error("No se pudieron cargar las fechas guardadas.");
  return (data || []).map((row) => row.date);
}
export async function readPeople(
  owner: string,
  signal: AbortSignal,
): Promise<Person[]> {
  if (demoMode) return demoPeople;
  const rows: Person[] = [];
  for (let from = 0; ; from += 200) {
    const { data, error } = await supabase!
      .from("people")
      .select("id,name,mention_count,details")
      .eq("user_id", owner)
      .order("id")
      .range(from, from + 199)
      .abortSignal(signal);
    if (error) throw new Error("No se pudieron cargar tus personas.");
    rows.push(...(data as Person[]));
    if (data.length < 200)
      return rows.sort((a, b) => a.name.localeCompare(b.name, "es"));
  }
}
export async function saveEntry(
  owner: string,
  date: string,
  content: string,
  original: Entry | null,
  signal?: AbortSignal,
): Promise<SaveResult> {
  if (demoMode) return Promise.resolve(saveDemoEntry(date, content));
  if (!original) {
    const capabilities = await api<{ supportsExpectedAbsent?: boolean }>(
      "/api/diary",
      owner,
      { signal },
    ).catch(() => null);
    if (!capabilities?.supportsExpectedAbsent)
      throw new Error(
        "El guardado de nuevas entradas desde la app aún no está disponible. Tu borrador se conserva.",
      );
  }
  return post<SaveResult>(
    "/api/diary",
    owner,
    {
      user_id: owner,
      date,
      content,
      ...(original
        ? { id: original.id, base_content: original.content }
        : { expected_absent: true }),
    },
    signal,
  );
}
