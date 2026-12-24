import type { MoodKey } from "./contracts";
export const emotions: { key: MoodKey; label: string; color: string }[] = [
  { key: "happiness", label: "Felicidad", color: "#8b6ce0" },
  { key: "tranquility", label: "Calma", color: "#25a699" },
  { key: "neutral", label: "Neutral", color: "#8793a3" },
  { key: "stress", label: "Estrés", color: "#ed9b55" },
  { key: "sadness", label: "Tristeza", color: "#609bdf" },
];
export type MoodValues = Record<MoodKey, number | null>;
export type EmotionEntry = {
  date: string;
  excerpt?: string;
} & Partial<MoodValues>;
export type PersonMetric = {
  name: string;
  displayName?: string;
  relationship?: string;
  count: number;
  share: number;
  firstDate: string;
  lastDate: string;
  dates: string[];
  emotions?: {
    samples: number;
    averages: MoodValues;
    sampleCounts: Record<MoodKey, number>;
    entries: EmotionEntry[];
  };
};
export type Connection = {
  key: string;
  source: string;
  target: string;
  sourceLabel?: string;
  targetLabel?: string;
  count: number;
  dates: string[];
};
export type TimelinePoint = EmotionEntry & {
  startDate: string;
  endDate: string;
  samples: number;
  entries: number;
  timestamp: number;
};
export type SavedReport = {
  weekSummary: string;
  instagramQuote: string;
  generatedAt: string;
};
export type FullAnalytics = {
  period: string;
  start: string;
  end: string;
  totalDays: number;
  entryCount: number;
  previousEntryCount: number | null;
  totalWords: number;
  averageWords: number;
  activePercent: number;
  currentStreak: number;
  bestStreak: number;
  people: PersonMetric[];
  connections: Connection[];
  weekday: { label: string; count: number }[];
  frequentDay: string | null;
  timeline: TimelinePoint[];
  bucketDays: number;
  moodSamples: number;
  averages: MoodValues;
  previousAverages: MoodValues;
  calendar: {
    date: string;
    hasEntry: boolean;
    words: number;
    dominantEmotions: MoodKey[];
    dominantScore: number | null;
  }[];
  calendarStart: string;
  calendarEnd: string;
};
// Presentation only; intensities in storage and unknown dimensions stay unchanged.
export function distribution(values: Partial<MoodValues>) {
  const known = emotions.filter(
    (e) =>
      typeof values[e.key] === "number" &&
      Number.isFinite(values[e.key]) &&
      values[e.key]! >= 0 &&
      values[e.key]! <= 100,
  );
  const total = known.reduce((sum, e) => sum + values[e.key]!, 0);
  const shares = Object.fromEntries(
    emotions.map((e) => [e.key, null]),
  ) as MoodValues;
  if (total > 0) {
    const portions = known.map((e, index) => {
      const exact = (values[e.key]! / total) * 1000;
      return {
        key: e.key,
        index,
        units: Math.floor(exact),
        remainder: exact - Math.floor(exact),
      };
    });
    let remaining = 1000 - portions.reduce((sum, p) => sum + p.units, 0);
    for (const part of [...portions].sort(
      (a, b) => b.remainder - a.remainder || a.index - b.index,
    )) {
      if (remaining-- <= 0) break;
      part.units++;
    }
    for (const part of portions) shares[part.key] = part.units / 10;
  }
  return { shares, total, partial: known.length < emotions.length };
}
export const personLabel = (person: PersonMetric) =>
  person.displayName || person.name;
export function pointLabel(point: TimelinePoint) {
  return point.samples > 1
    ? `${point.startDate} – ${point.endDate} · media de ${point.samples} entradas`
    : point.date;
}
export function graphPositions(people: PersonMetric[], focus = "") {
  focus = people.some((p) => p.name === focus) ? focus : "";
  const ordered = focus
    ? [
        ...people.filter((p) => p.name === focus),
        ...people.filter((p) => p.name !== focus),
      ]
    : people;
  return ordered.map((person, index) => {
    if (focus && index === 0) return { person, x: 180, y: 180 };
    const offset = focus ? index - 1 : index;
    const ring = Math.floor(offset / 12);
    const inRing = Math.min(12, ordered.length - (focus ? 1 : 0) - ring * 12);
    const angle =
      (2 * Math.PI * (offset % 12)) / Math.max(1, inRing) - Math.PI / 2;
    const radius = 115 + ring * 80;
    return {
      person,
      x: 180 + Math.cos(angle) * radius,
      y: 180 + Math.sin(angle) * radius,
    };
  });
}
