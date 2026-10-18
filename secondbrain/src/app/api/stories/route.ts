import { getRequestUser } from "@/lib/api-auth";
import { getDatabaseClient } from "@/lib/supabase";
import {
  diaryToday,
  isStoryId,
  parseStoryCursor,
  storyCursor,
  storyDate,
  validStoryText,
} from "@/lib/diary-stories";
import { storyBody, storyFailure, storyJson } from "@/lib/story-api";
export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return storyJson({ error: "Debes iniciar sesión." }, 401);
  const url = new URL(request.url),
    status = url.searchParams.get("status") || "active",
    cursor = url.searchParams.get("cursor");
  const parsed = parseStoryCursor(cursor);
  if (!["active", "closed"].includes(status) || (cursor && !parsed))
    return storyJson({ error: "Filtro no válido." }, 400);
  try {
    const db = getDatabaseClient();
    let query = db
      .from("diary_stories")
      .select("*")
      .eq("user_id", user.uid)
      .eq("status", status)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(21);
    if (parsed)
      query = query.or(
        `created_at.lt.${parsed.time},and(created_at.eq.${parsed.time},id.lt.${parsed.id})`,
      );
    const [result, active, closed, prefs] = await Promise.all([
      query,
      db
        .from("diary_stories")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.uid)
        .eq("status", "active"),
      db
        .from("diary_stories")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.uid)
        .eq("status", "closed"),
      db
        .from("diary_story_preferences")
        .select("dismissed_date")
        .eq("user_id", user.uid)
        .maybeSingle(),
    ]);
    if (result.error || active.error || closed.error || prefs.error)
      throw new Error("Read unavailable");
    const rows = result.data || [];
    return storyJson({
      stories: rows.slice(0, 20),
      nextCursor: rows.length > 20 ? storyCursor(rows[19]) : null,
      counts: { active: active.count, closed: closed.count },
      dismissedDate: prefs.data?.dismissed_date || null,
      today: diaryToday(),
    });
  } catch (error) {
    return storyFailure(error);
  }
}
export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return storyJson({ error: "Debes iniciar sesión." }, 401);
  const body = await storyBody(request);
  if (
    !body ||
    !isStoryId(body.requestId) ||
    !validStoryText(body.title, 90) ||
    !validStoryText(body.question, 240) ||
    !(body.followupDate === null || storyDate(body.followupDate)) ||
    !(body.sourceEntryId == null || isStoryId(body.sourceEntryId))
  )
    return storyJson(
      { error: "Revisa el título, la pregunta y la fecha." },
      400,
    );
  try {
    const { data, error } = await getDatabaseClient().rpc(
      "create_diary_story",
      {
        p_owner: user.uid,
        p_request_id: body.requestId,
        p_title: body.title.trim(),
        p_question: body.question.trim(),
        p_followup_date: body.followupDate,
        p_source_entry_id: body.sourceEntryId || null,
      },
    );
    if (error) throw error;
    return storyJson({ story: data }, 201);
  } catch (error) {
    return storyFailure(error);
  }
}
