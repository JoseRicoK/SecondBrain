import type { Entry, Person, SaveResult, Story } from "./contracts";
import { localDate, shiftDate } from "./dates";

const today = localDate();
const entries = new Map<string, Entry>();
entries.set(today, {
  id: "demo-entry",
  user_id: "demo",
  date: today,
  content:
    "Hoy he empezado el día con un paseo tranquilo. Me ha venido bien salir sin prisas y tener un rato para mí.\n\nDespués he quedado con Ana para tomar un café. Hablamos de ese viaje que llevamos tiempo queriendo hacer y acabamos mirando fechas. Me hace ilusión tener algo así en el horizonte.\n\nPor la tarde he avanzado con mi proyecto. Ha habido algún momento de agobio, pero al terminar me he sentido contento con lo que he conseguido. Quiero recordar que avanzar un poco también cuenta.",
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  mentioned_people: ["Ana"],
  happiness: 78,
  tranquility: 62,
  neutral: 20,
  stress: 35,
  sadness: 8,
});
export const demoPeople: Person[] = [
  {
    id: "demo-ana",
    name: "Ana",
    mention_count: 12,
    details: {
      relacion: { entries: [{ value: "Amiga", date: today }] },
      detalles: {
        entries: [
          {
            value:
              "Hemos quedado para tomar un café y hablar de nuestro próximo viaje.",
            date: today,
          },
        ],
      },
    },
  },
  {
    id: "demo-pablo",
    name: "Pablo",
    mention_count: 8,
    details: {
      relacion: { entries: [{ value: "Hermano", date: today }] },
      detalles: {
        entries: [
          {
            value: "Salimos a caminar el domingo.",
            date: shiftDate(today, -1),
          },
        ],
      },
    },
  },
];
export function demoEntry(date = today): Entry | null {
  return entries.get(date) || null;
}
export function saveDemoEntry(date: string, content: string): SaveResult {
  const entry = {
    ...(entries.get(date) || entries.get(today)!),
    id: `demo-${date}`,
    date,
    content,
    updated_at: new Date().toISOString(),
  };
  entries.set(date, entry);
  return { entry, analysis: null };
}
const story: Story = {
  id: "demo-story",
  title: "Ese viaje pendiente",
  question: "¿Cómo va la organización del viaje con Ana?",
  status: "active",
  followup_date: shiftDate(today, 3),
  source_date: today,
  lesson: "",
  updated_at: new Date().toISOString(),
};
// Development-only adapter. No production network requests or AI consumption.
export async function demoApi<T>(path: string, init?: RequestInit): Promise<T> {
  if (init?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
  if (path.startsWith("/api/subscription/status"))
    return {
      currentPlan: "pro",
      complimentaryPro: true,
      planLimits: {
        personalChatMessages: 50,
        personChatMessages: 150,
        hasStatistics: true,
        statisticsAccess: 10,
      },
      monthlyUsage: {
        personalChatMessages: 3,
        personChatMessages: 1,
        statisticsAccess: 0,
      },
    } as T;
  if (path.startsWith("/api/statistics/person-emotions")) {
    const cursor = new URL(path, "http://localhost").searchParams.get("cursor");
    return {
      entries: [0, 1, 2].map((i) => ({
        date: shiftDate(today, -i - (cursor ? 3 : 0)),
        happiness: 85 - i,
        tranquility: 60,
        neutral: 15,
        stress: 20,
        sadness: 5,
      })),
      nextCursor: cursor ? null : `82|${shiftDate(today, -2)}`,
    } as T;
  }
  if (path.startsWith("/api/statistics/connections"))
    return {
      entries: [0, 1, 2, 3, 4].map((i) => ({
        date: shiftDate(today, -i),
        excerpt: "Un recuerdo de prueba con Ana y Pablo.",
        happiness: 75,
        tranquility: 60,
        neutral: 15,
        stress: 20,
        sadness: 5,
      })),
    } as T;
  if (path.startsWith("/api/statistics/report"))
    return {
      weekSummary: "Resumen sintético de la semana para pruebas.",
      instagramQuote: "Un paso pequeño también cuenta.",
      generatedAt: new Date().toISOString(),
    } as T;
  if (path.startsWith("/api/statistics/analytics")) {
    const averages = {
      happiness: 72,
      tranquility: 58,
      neutral: 25,
      stress: 30,
      sadness: 12,
    };
    return {
      analytics: {
        period:
          new URL(path, "http://localhost").searchParams.get("period") || "30",
        start: shiftDate(today, -29),
        end: today,
        totalDays: 30,
        entryCount: 24,
        previousEntryCount: 18,
        totalWords: 6380,
        averageWords: 266,
        activePercent: 80,
        currentStreak: 5,
        bestStreak: 9,
        moodSamples: 24,
        averages,
        previousAverages: { ...averages, happiness: 65 },
        people: [
          {
            name: "demo-ana",
            displayName: "Ana",
            count: 12,
            relationship: "Amiga",
          },
          {
            name: "demo-pablo",
            displayName: "Pablo",
            count: 8,
            relationship: "Hermano",
          },
          {
            name: "demo-carmen",
            displayName: "Carmen",
            count: 7,
            relationship: "Familia",
          },
          {
            name: "demo-marcos",
            displayName: "Marcos",
            count: 6,
            relationship: "Compañero",
          },
          {
            name: "demo-julia",
            displayName: "Julia",
            count: 5,
            relationship: "Amiga",
          },
          {
            name: "demo-dani",
            displayName: "Daniel",
            count: 4,
            relationship: "Amigo",
          },
          {
            name: "demo-elena",
            displayName: "Elena",
            count: 3,
            relationship: "Compañera",
          },
          {
            name: "demo-alex",
            displayName: "Álex Fernández",
            count: 1,
            relationship: "Vecino",
          },
        ].map((person) => ({
          ...person,
          share: Math.round((person.count / 24) * 100),
          firstDate: shiftDate(today, -29),
          lastDate: today,
          dates: [today],
          emotions: {
            samples: 12,
            averages,
            sampleCounts: {
              happiness: 12,
              tranquility: 12,
              neutral: 12,
              stress: 12,
              sadness: 12,
            },
            entries: [{ date: today, ...averages }],
          },
        })),
        connections: [
          {
            key: "demo-pair",
            source: "demo-ana",
            target: "demo-pablo",
            sourceLabel: "Ana",
            targetLabel: "Pablo",
            count: 5,
            dates: [0, 1, 2, 3, 4].map((i) => shiftDate(today, -i)),
          },
          ...[
            ["demo-ana", "Ana", "demo-carmen", "Carmen", 3],
            ["demo-ana", "Ana", "demo-julia", "Julia", 2],
            ["demo-pablo", "Pablo", "demo-carmen", "Carmen", 4],
            ["demo-marcos", "Marcos", "demo-elena", "Elena", 3],
            ["demo-marcos", "Marcos", "demo-dani", "Daniel", 2],
            ["demo-julia", "Julia", "demo-dani", "Daniel", 1],
          ].map(([source, sourceLabel, target, targetLabel, count]) => ({
            key: `${source}:${target}`,
            source: String(source),
            sourceLabel: String(sourceLabel),
            target: String(target),
            targetLabel: String(targetLabel),
            count: Number(count),
            dates: [today],
          })),
        ],
        timeline: Array.from({ length: 7 }, (_, i) => ({
          date: shiftDate(today, i - 6),
          startDate: shiftDate(today, i - 6),
          endDate: shiftDate(today, i - 6),
          samples: 1,
          entries: 1,
          timestamp: Date.parse(shiftDate(today, i - 6)),
          happiness: 50 + i * 4,
          tranquility: 62,
          neutral: 20,
          stress: 35,
          sadness: 8,
        })),
        bucketDays: 1,
        weekday: ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map(
          (label, i) => ({ label, count: i + 1 }),
        ),
        frequentDay: "Dom",
        calendarStart: shiftDate(today, -83),
        calendarEnd: today,
        calendar: Array.from({ length: 84 }, (_, i) => ({
          date: shiftDate(today, i - 83),
          hasEntry: i > 59,
          words: i > 59 ? 210 : 0,
          dominantEmotions: i > 59 ? ["happiness"] : [],
          dominantScore: i > 59 ? 72 : null,
        })),
      },
      report: null,
    } as T;
  }
  if (path.startsWith("/api/stories/"))
    return {
      story,
      source: {
        id: "demo-entry",
        date: today,
        content: entries.get(today)!.content,
      },
      moments: [],
      nextCursor: null,
    } as T;
  if (path.startsWith("/api/stories"))
    return {
      stories: [story],
      nextCursor: null,
      counts: { active: 1, closed: 0 },
    } as T;
  if (path.startsWith("/api/diary-analysis"))
    return { analysis: { status: "done" }, entry: entries.get(today) } as T;
  if (
    (path === "/api/personal-chat" || path === "/api/chat-person") &&
    String(init?.body).includes("Prueba de formato Markdown")
  )
    return {
      response:
        "## Tus recuerdos\n\nUn momento **importante** y otro *tranquilo*.\n\n- Un paseo\n- Una conversación\n\n1. Escribir\n2. Reflexionar\n\n> Una idea para recordar.\n\n| Día | Emoción |\n| --- | --- |\n| Lunes | Calma |\n\nUsa `una pausa` y [un enlace](https://example.invalid/recuerdo).\n\n![Recuerdo ilustrado](https://example.invalid/tracker.png)",
    } as T;
  if (path === "/api/personal-chat" || path === "/api/chat-person")
    return {
      response:
        "Esta es una conversación de demostración con datos ficticios. En tu cuenta, LumaDiary responderá a partir de tus entradas y respetará los límites de tu plan.",
    } as T;
  throw new Error("Esta acción estará disponible al entrar con tu cuenta.");
}
