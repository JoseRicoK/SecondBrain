// API shapes match the existing web endpoints. Never import server modules here.
export type MoodKey =
  "happiness" | "tranquility" | "neutral" | "stress" | "sadness";
export type Entry = {
  id: string;
  user_id: string;
  date: string;
  content: string;
  updated_at: string;
  created_at: string;
  mentioned_people?: string[];
} & Partial<Record<MoodKey, number | null>>;
export type Person = {
  id: string;
  name: string;
  mention_count: number;
  details: Record<
    string,
    { entries: { value: string; date: string | null }[] }
  >;
};
export type Analysis = {
  status: "queued" | "processing" | "done" | "failed" | "skipped";
  error?: string;
  warning?: string;
} | null;
export type SaveResult = { entry: Entry; analysis: Analysis };
export type Message = { role: "user" | "assistant"; content: string };
export type Plan = {
  currentPlan: string;
  complimentaryPro: boolean;
  planLimits: {
    personalChatMessages: number;
    personChatMessages: number;
    hasStatistics: boolean;
    statisticsAccess?: number;
  };
  monthlyUsage: {
    personalChatMessages?: number;
    personChatMessages?: number;
    statisticsAccess?: number;
  };
};
export type Analytics = {
  entryCount: number;
  totalWords: number;
  currentStreak: number;
  bestStreak: number;
  moodSamples: number;
  averages: Record<MoodKey, number | null>;
  people: { name: string; displayName?: string; count: number }[];
  timeline: ({ date: string } & Partial<Record<MoodKey, number | null>>)[];
};
export type Story = {
  id: string;
  title: string;
  question: string;
  status: "active" | "closed";
  followup_date: string | null;
  source_date: string | null;
  lesson: string;
  updated_at: string;
};
export type StoryDetail = {
  story: Story;
  source: { id: string; date: string; content: string } | null;
  moments: { id: string; date: string; content: string }[];
  nextCursor: string | null;
};
