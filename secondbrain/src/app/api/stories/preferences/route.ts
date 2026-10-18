import { getRequestUser } from "@/lib/api-auth";
import { getDatabaseClient } from "@/lib/supabase";
import { diaryToday } from "@/lib/diary-stories";
import { storyFailure, storyJson } from "@/lib/story-api";
export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return storyJson({ error: "Debes iniciar sesión." }, 401);
  try {
    const { error } = await getDatabaseClient()
      .from("diary_story_preferences")
      .upsert({ user_id: user.uid, dismissed_date: diaryToday() });
    if (error) throw error;
    return storyJson({ dismissedDate: diaryToday() });
  } catch (error) {
    return storyFailure(error);
  }
}
