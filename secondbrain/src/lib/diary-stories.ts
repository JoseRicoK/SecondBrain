// Shared data contract; server ownership always comes from the verified session.
export type DiaryStory = {
  id: string;
  user_id: string;
  request_id: string;
  title: string;
  question: string;
  source_entry_id: string | null;
  source_date: string | null;
  followup_date: string | null;
  status: "active" | "closed";
  lesson: string;
  created_at: string;
  updated_at: string;
};
export type StoryMoment = {
  request_id?: string;
  id: string;
  story_id: string;
  entry_id: string | null;
  date: string;
  content: string;
  created_at: string;
};
export type StoryDetail = {
  story: DiaryStory;
  source: { id: string; date: string; content: string } | null;
  moments: StoryMoment[];
  nextCursor: string | null;
};
export const STORY_LIMIT = 3;
export const isStoryId = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
export function storyDate(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < "1900-01-01" ||
    value > "2200-12-31"
  )
    return false;
  const d = new Date(value + "T12:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
export function diaryToday() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(
    new Date(),
  );
}
export function displayStoryDate(value: string) {
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value + "T12:00:00Z"));
}
export function nextStoryDay() {
  const d = new Date(diaryToday() + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
export const storyQuestion = (title: string) => `¿Cómo ha seguido «${title}»?`;
export function validStoryText(
  value: unknown,
  max: number,
  allowEmpty = false,
): value is string {
  return (
    typeof value === "string" &&
    value.length <= max &&
    (allowEmpty || value.trim().length > 0)
  );
}
// Strict whitelisting before interpolating a composite PostgREST cursor.
export function parseStoryCursor(value: string | null) {
  if (!value) return null;
  const [time, id, ...extra] = value.split("|");
  if (
    extra.length ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(
      time,
    ) ||
    Number.isNaN(Date.parse(time)) ||
    !isStoryId(id)
  )
    return null;
  return { time, id };
}
export function storyCursor(row: { created_at: string; id: string }) {
  return `${row.created_at}|${row.id}`;
}
