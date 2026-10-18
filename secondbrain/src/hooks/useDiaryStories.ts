"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { DiaryStory } from "@/lib/diary-stories";
export async function storyRequest<T>(url: string, init: RequestInit = {}) {
  const response = await authenticatedFetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new Error(
      data?.error || "No se pudieron cargar tus historias. Inténtalo de nuevo.",
    );
  return data as T;
}
export function useDiaryStories(userId?: string) {
  const [state, setState] = useState<{
    owner?: string;
    active: DiaryStory[];
    counts: { active: number; closed: number };
    dismissedDate: string | null;
    loading: boolean;
    error: string | null;
  }>({
    active: [],
    counts: { active: 0, closed: 0 },
    dismissedDate: null,
    loading: true,
    error: null,
  });
  const owner = useRef(userId);
  owner.current = userId;
  const revision = useRef(0);
  const refresh = useCallback(async () => {
    if (!userId) return;
    const token = ++revision.current;
    setState((s) => ({ ...s, error: null, loading: true }));
    try {
      const data = await storyRequest<{
        stories: DiaryStory[];
        counts: { active: number; closed: number };
        dismissedDate: string | null;
      }>("/api/stories");
      if (!Array.isArray(data.stories) || !data.counts)
        throw new Error("No se pudieron cargar tus historias.");
      if (owner.current === userId && token === revision.current)
        setState({
          owner: userId,
          active: data.stories,
          counts: data.counts,
          dismissedDate: data.dismissedDate,
          loading: false,
          error: null,
        });
    } catch (error) {
      if (owner.current === userId && token === revision.current)
        setState((s) => ({
          ...s,
          owner: userId,
          loading: false,
          error:
            error instanceof Error
              ? error.message
              : "No se pudieron cargar tus historias.",
        }));
    }
  }, [userId]);
  useEffect(() => {
    setState({
      owner: userId,
      active: [],
      counts: { active: 0, closed: 0 },
      dismissedDate: null,
      loading: !!userId,
      error: null,
    });
    void refresh();
    return () => {
      revision.current++;
    };
  }, [userId, refresh]);
  useEffect(() => {
    if (!userId) return;
    const onFocus = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [userId, refresh]);
  const dismiss = async () => {
    if (!userId) return;
    const data = await storyRequest<{ dismissedDate: string }>(
      "/api/stories/preferences",
      { method: "POST" },
    );
    if (owner.current === userId)
      setState((s) => ({ ...s, dismissedDate: data.dismissedDate }));
  };
  const safeState =
    state.owner === userId
      ? state
      : {
          active: [],
          counts: { active: 0, closed: 0 },
          dismissedDate: null,
          loading: !!userId,
          error: null,
        };
  return { ...safeState, refresh, dismiss };
}
export type StoriesController = ReturnType<typeof useDiaryStories>;
