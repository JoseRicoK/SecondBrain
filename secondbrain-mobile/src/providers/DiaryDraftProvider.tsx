import { createContext, useContext, useState, type ReactNode } from "react";
import type { Entry } from "../lib/contracts";
export type DiaryDraft = { text: string; original: Entry | null };
const Context = createContext<Map<string, DiaryDraft> | null>(null);
// Mounted outside every route and keyed by authenticated owner in the root.
// Navigation retains text; sign-out/account changes discard private drafts.
export function DiaryDraftProvider({ children }: { children: ReactNode }) {
  const [drafts] = useState(() => new Map<string, DiaryDraft>());
  return <Context.Provider value={drafts}>{children}</Context.Provider>;
}
export function useDiaryDrafts() {
  const drafts = useContext(Context);
  if (!drafts) throw new Error("No se pudo abrir el borrador del diario.");
  return drafts;
}
