import { getRequestUser } from "@/lib/api-auth";
import { getDatabaseClient } from "@/lib/supabase";
import {
  isStoryId,
  parseStoryCursor,
  storyCursor,
  storyDate,
  validStoryText,
} from "@/lib/diary-stories";
import { storyBody, storyFailure, storyJson } from "@/lib/story-api";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  const user = await getRequestUser(request);
  if (!user) return storyJson({ error: "Debes iniciar sesión." }, 401);
  const { id } = await context.params;
  const cursor = new URL(request.url).searchParams.get("cursor");
  const parsed = parseStoryCursor(cursor);
  if (!isStoryId(id) || (cursor && !parsed))
    return storyJson({ error: "Historia no válida." }, 400);
  try {
    const db = getDatabaseClient();
    const { data: story, error } = await db
      .from("diary_stories")
      .select("*")
      .eq("user_id", user.uid)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!story) return storyJson({ error: "Historia no encontrada." }, 404);
    let q = db
      .from("diary_story_moments")
      .select("id,story_id,entry_id,date,content,created_at,request_id")
      .eq("user_id", user.uid)
      .eq("story_id", id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(31);
    if (parsed)
      q = q.or(
        `created_at.lt.${parsed.time},and(created_at.eq.${parsed.time},id.lt.${parsed.id})`,
      );
    const [moments, source] = await Promise.all([
      q,
      story.source_entry_id
        ? db
            .from("diary_entries")
            .select("id,date,content")
            .eq("user_id", user.uid)
            .eq("id", story.source_entry_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (moments.error || source.error) throw new Error("Read unavailable");
    const rows = moments.data || [];
    return storyJson({
      story,
      source: source.data,
      moments: rows.slice(0, 30),
      nextCursor: rows.length > 30 ? storyCursor(rows[29]) : null,
    });
  } catch (error) {
    return storyFailure(error);
  }
}
export async function PATCH(request: Request, context: Context) {
  const user = await getRequestUser(request);
  if (!user) return storyJson({ error: "Debes iniciar sesión." }, 401);
  const { id } = await context.params,
    body = await storyBody(request);
  if (
    !isStoryId(id) ||
    !body ||
    typeof body.version !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T/.test(body.version) ||
    Number.isNaN(Date.parse(body.version)) ||
    !validStoryText(body.title, 90) ||
    !validStoryText(body.question, 240) ||
    !(body.followupDate === null || storyDate(body.followupDate)) ||
    !["active", "closed"].includes(body.status) ||
    !validStoryText(body.lesson, 1000, true)
  )
    return storyJson({ error: "Revisa los datos de la historia." }, 400);
  try {
    const { data, error } = await getDatabaseClient().rpc(
      "update_diary_story",
      {
        p_owner: user.uid,
        p_id: id,
        p_version: body.version,
        p_title: body.title.trim(),
        p_question: body.question.trim(),
        p_followup_date: body.followupDate,
        p_status: body.status,
        p_lesson: body.lesson.trim(),
      },
    );
    if (error) throw error;
    return storyJson({ story: data });
  } catch (error) {
    return storyFailure(error);
  }
}
export async function DELETE(request: Request, context: Context) {
  const user = await getRequestUser(request);
  if (!user) return storyJson({ error: "Debes iniciar sesión." }, 401);
  const { id } = await context.params;
  const body = await storyBody(request);
  if (
    !isStoryId(id) ||
    !body ||
    typeof body.version !== "string" ||
    Number.isNaN(Date.parse(body.version))
  )
    return storyJson({ error: "Historia no válida." }, 400);
  try {
    const { data, error } = await getDatabaseClient()
      .from("diary_stories")
      .delete()
      .eq("user_id", user.uid)
      .eq("id", id)
      .eq("updated_at", body.version)
      .select("id");
    if (error) throw error;
    if (!data?.length)
      return storyJson(
        {
          error:
            "La historia ha cambiado o ya no existe. Actualiza antes de eliminarla.",
        },
        409,
      );
    return storyJson({ deleted: true });
  } catch (error) {
    return storyFailure(error);
  }
}
