import { after } from "next/server";
import { getRequestUser } from "@/lib/api-auth";
import { getDatabaseClient } from "@/lib/supabase";
import {
  diaryToday,
  isStoryId,
  storyDate,
  validStoryText,
} from "@/lib/diary-stories";
import { getAnalysisJob, publishAnalysisJob } from "@/lib/diary-analysis-jobs";
import { storyBody, storyFailure, storyJson } from "@/lib/story-api";
export const maxDuration = 30;
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getRequestUser(request);
  if (!user) return storyJson({ error: "Debes iniciar sesión." }, 401);
  const { id } = await context.params,
    body = await storyBody(request);
  if (
    !isStoryId(id) ||
    !body ||
    !isStoryId(body.requestId) ||
    !validStoryText(body.content, 5000) ||
    !storyDate(body.date) ||
    body.date > diaryToday()
  )
    return storyJson({ error: "Revisa el texto y la fecha." }, 400);
  try {
    const { data, error } = await getDatabaseClient().rpc(
      "append_diary_story_moment",
      {
        p_owner: user.uid,
        p_story_id: id,
        p_request_id: body.requestId,
        p_date: body.date,
        p_content: body.content.trim(),
      },
    );
    if (error) throw error;
    // Queue publication is separate from persistence; an unavailable worker never undoes a saved answer.
    after(async () => {
      if (!data.entryId) return;
      try {
        await publishAnalysisJob(await getAnalysisJob(data.entryId, user.uid));
      } catch {
        console.warn("Story diary analysis publication pending");
      }
    });
    return storyJson(data, 201);
  } catch (error) {
    return storyFailure(error);
  }
}
