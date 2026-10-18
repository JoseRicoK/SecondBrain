import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  auth: vi.fn(),
  rpc: vi.fn(),
  db: vi.fn(),
  after: vi.fn(),
  job: vi.fn(),
  publish: vi.fn(),
  results: [] as any[],
  queries: [] as any[],
}));
vi.mock("@/lib/api-auth", () => ({ getRequestUser: m.auth }));
vi.mock("@/lib/supabase", () => ({ getDatabaseClient: m.db }));
vi.mock("@/lib/diary-analysis-jobs", () => ({
  getAnalysisJob: m.job,
  publishAnalysisJob: m.publish,
}));
vi.mock("next/server", async (original) => ({
  ...(await original<any>()),
  after: m.after,
}));
import { GET, POST } from "@/app/api/stories/route";
import { GET as detail, PATCH, DELETE } from "@/app/api/stories/[id]/route";
import { POST as moment } from "@/app/api/stories/[id]/moments/route";
import { POST as preferences } from "@/app/api/stories/preferences/route";
import {
  diaryToday,
  displayStoryDate,
  isStoryId,
  nextStoryDay,
  parseStoryCursor,
  storyCursor,
  storyDate,
  storyQuestion,
  validStoryText,
} from "@/lib/diary-stories";
import { storyFailure, storyBody } from "@/lib/story-api";
const owner = "10000000-0000-4000-8000-000000000001",
  id = "20000000-0000-4000-8000-000000000001",
  requestId = "30000000-0000-4000-8000-000000000001";
const context = { params: Promise.resolve({ id }) };
const request = (body?: any, url = "https://test.local/api/stories") =>
  new Request(url, {
    method: body === undefined ? "GET" : "POST",
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
const create = {
  requestId,
  title: "Conversación",
  question: "¿Cómo fue?",
  followupDate: "2026-10-19",
  sourceEntryId: id,
};
const changes = {
  version: "2026-10-18T10:00:00.123456Z",
  title: "Nuevo título",
  question: "¿Cómo continúa?",
  followupDate: null,
  status: "active",
  lesson: "",
};
beforeEach(() => {
  vi.clearAllMocks();
  m.results = [];
  m.queries = [];
  m.auth.mockResolvedValue({ uid: owner });
  m.rpc.mockResolvedValue({ data: { id }, error: null });
  m.job.mockResolvedValue({ status: "queued" });
  m.publish.mockResolvedValue(undefined);
  m.db.mockReturnValue({
    rpc: m.rpc,
    from: (table: string) => {
      const result = m.results.shift() || { data: [], error: null, count: 0 };
      const q: any = { table };
      for (const name of [
        "select",
        "eq",
        "lt",
        "gt",
        "order",
        "limit",
        "or",
        "delete",
        "upsert",
      ])
        q[name] = vi.fn(() => q);
      q.maybeSingle = vi.fn(() => Promise.resolve(result));
      q.then = (a: any, b: any) => Promise.resolve(result).then(a, b);
      m.queries.push(q);
      return q;
    },
  });
});
it("validates diary dates, UUIDs, text, Madrid today and untrusted cursors", () => {
  expect(storyDate("2026-02-30")).toBe(false);
  expect(storyDate("2024-02-29")).toBe(true);
  expect(storyDate("1899-12-31")).toBe(false);
  expect(storyDate("2201-01-01")).toBe(false);
  expect(storyDate(null)).toBe(false);
  expect(isStoryId(id)).toBe(true);
  expect(isStoryId("not-id")).toBe(false);
  expect(validStoryText(" ", 90)).toBe(false);
  expect(validStoryText("", 1000, true)).toBe(true);
  expect(storyQuestion("Ana")).toContain("Ana");
  expect(displayStoryDate("2026-10-18")).toContain("18 de octubre");
  expect(storyDate(diaryToday())).toBe(true);
  expect(nextStoryDay() > diaryToday()).toBe(true);
  const row = { created_at: "2026-10-18T10:22:33.123456+00:00", id };
  expect(parseStoryCursor(storyCursor(row))).toEqual({
    time: row.created_at,
    id,
  });
  expect(parseStoryCursor(null)).toBe(null);
  expect(parseStoryCursor("bad")).toBe(null);
  expect(parseStoryCursor(`${row.created_at}|${id}|extra`)).toBe(null);
  expect(parseStoryCursor("or(user_id.eq.other)|" + id)).toBe(null);
});
it("every route authenticates before touching the database", async () => {
  m.auth.mockResolvedValue(null);
  for (const call of [
    () => GET(request()),
    () => POST(request(create)),
    () => detail(request(), context),
    () => PATCH(request(changes), context),
    () => DELETE(request(changes), context),
    () => moment(request({}), context),
    () => preferences(request({})),
  ])
    expect((await call()).status).toBe(401);
  expect(m.db).not.toHaveBeenCalled();
});
it.each([
  { title: "" },
  { question: " " },
  { requestId: "bad" },
  { followupDate: "2026-02-30" },
  { sourceEntryId: "other" },
  { title: "x".repeat(91) },
])("rejects invalid creation %j", async (patch) => {
  expect((await POST(request({ ...create, ...patch }))).status).toBe(400);
  expect(m.db).not.toHaveBeenCalled();
});
it("creates from the authenticated owner and ignores a forged client user", async () => {
  const res = await POST(request({ ...create, userId: "other" }));
  expect(res.status).toBe(201);
  expect(res.headers.get("cache-control")).toBe("private, no-store");
  expect(m.rpc).toHaveBeenCalledWith(
    "create_diary_story",
    expect.objectContaining({ p_owner: owner, p_source_entry_id: id }),
  );
  expect((await res.json()).story.id).toBe(id);
});
it("supports manual stories without a source or date", async () => {
  expect(
    (
      await POST(
        request({ ...create, sourceEntryId: null, followupDate: null }),
      )
    ).status,
  ).toBe(201);
});
it("returns safe conflicts and foreign source failures", async () => {
  m.rpc
    .mockResolvedValueOnce({
      error: { code: "P0001", message: "active_limit" },
    })
    .mockResolvedValueOnce({ error: { code: "P0002" } })
    .mockRejectedValueOnce(new Error("secret backend output"));
  expect((await POST(request(create))).status).toBe(409);
  expect((await POST(request(create))).status).toBe(404);
  const res = await POST(request(create));
  expect(res.status).toBe(500);
  expect(JSON.stringify(await res.json())).not.toContain("secret");
});
it("reads only owner-scoped rows, exact counts, preferences and a composite continuation", async () => {
  const rows = Array.from({ length: 21 }, (_, i) => ({
    id,
    created_at: "2026-10-18T10:22:33.123456+00:00",
    title: String(i),
  }));
  m.results = [
    { data: rows },
    { count: 3 },
    { count: 25 },
    { data: { dismissed_date: "2026-10-18" } },
  ];
  const res = await GET(
    request(
      undefined,
      "https://test.local/api/stories?status=closed&cursor=" +
        encodeURIComponent(storyCursor(rows[0])),
    ),
  );
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.stories).toHaveLength(20);
  expect(body.counts).toEqual({ active: 3, closed: 25 });
  expect(body.nextCursor).toBe(storyCursor(rows[19]));
  expect(body.dismissedDate).toBe("2026-10-18");
  for (const q of m.queries)
    expect(q.eq).toHaveBeenCalledWith("user_id", owner);
  expect(m.queries[0].or).toHaveBeenCalledWith(
    expect.stringContaining("created_at.lt."),
  );
});
it("rejects malformed list filters and fails rather than claiming an empty diary", async () => {
  expect(
    (await GET(request(undefined, "https://test.local?status=other"))).status,
  ).toBe(400);
  expect(
    (await GET(request(undefined, "https://test.local?cursor=bad"))).status,
  ).toBe(400);
  m.results = [{ error: { message: "down" } }];
  expect((await GET(request())).status).toBe(500);
});
it("reads detail and each linked resource with independently checked ownership", async () => {
  m.results = [
    { data: { id, source_entry_id: requestId } },
    { data: [{ id, content: "Response" }] },
    { data: { id: requestId, content: "Original", date: "2020-01-01" } },
  ];
  const res = await detail(request(), context);
  expect(res.status).toBe(200);
  expect((await res.json()).source.date).toBe("2020-01-01");
  m.queries.forEach((q) => expect(q.eq).toHaveBeenCalledWith("user_id", owner));
});
it("detail supports older moments and a missing original entry", async () => {
  const rows = Array.from({ length: 31 }, () => ({
    id,
    created_at: "2026-10-18T10:00:00Z",
  }));
  m.results = [{ data: { id, source_entry_id: null } }, { data: rows }];
  const res = await detail(
    request(
      undefined,
      "https://test.local?cursor=" + encodeURIComponent(storyCursor(rows[0])),
    ),
    context,
  );
  const data = await res.json();
  expect(data.source).toBeNull();
  expect(data.moments).toHaveLength(30);
  expect(data.nextCursor).toBe(storyCursor(rows[29]));
  expect(m.queries[1].or).toHaveBeenCalled();
});
it("detail rejects bad selectors, missing stories and database failures", async () => {
  expect(
    (await detail(request(), { params: Promise.resolve({ id: "bad" }) }))
      .status,
  ).toBe(400);
  expect(
    (await detail(request(undefined, "https://test.local?cursor=bad"), context))
      .status,
  ).toBe(400);
  m.results = [{ data: null }];
  expect((await detail(request(), context)).status).toBe(404);
  m.results = [{ error: { code: "down" } }];
  expect((await detail(request(), context)).status).toBe(500);
  m.results = [{ data: { id } }, { error: { code: "down" } }];
  expect((await detail(request(), context)).status).toBe(500);
});
it.each([
  { version: "bad" },
  { lesson: "x".repeat(1001) },
  { status: "deleted" },
  { title: "" },
  { question: "" },
  { followupDate: "bad" },
])("rejects invalid updates %j", async (patch) =>
  expect((await PATCH(request({ ...changes, ...patch }), context)).status).toBe(
    400,
  ),
);
it("updates via versioned owner-scoped RPC; conflicts retain a safe message", async () => {
  expect((await PATCH(request(changes), context)).status).toBe(200);
  expect(m.rpc).toHaveBeenCalledWith(
    "update_diary_story",
    expect.objectContaining({
      p_owner: owner,
      p_id: id,
      p_version: changes.version,
    }),
  );
  m.rpc.mockResolvedValueOnce({
    error: { code: "P0001", message: "version_conflict" },
  });
  expect((await PATCH(request(changes), context)).status).toBe(409);
});
it("deletes only the authenticated owner and supplied revision", async () => {
  m.results = [{ data: [{ id }] }];
  expect((await DELETE(request(changes), context)).status).toBe(200);
  expect(m.queries[0].eq).toHaveBeenCalledWith("user_id", owner);
  expect(m.queries[0].eq).toHaveBeenCalledWith("updated_at", changes.version);
  expect((await DELETE(request({ version: "bad" }), context)).status).toBe(400);
  expect((await DELETE(request(changes), context)).status).toBe(409);
  m.results = [{ error: { code: "down" } }];
  expect((await DELETE(request(changes), context)).status).toBe(500);
});
it("persists an answer atomically before scheduling the existing analysis worker", async () => {
  m.rpc.mockResolvedValueOnce({
    data: { entryId: id, moment: { id: requestId } },
    error: null,
  });
  const res = await moment(
    request({
      requestId,
      date: "2020-01-02",
      content: " Lo hablamos. ",
      userId: "forged",
    }),
    context,
  );
  expect(res.status).toBe(201);
  expect(m.rpc).toHaveBeenCalledWith(
    "append_diary_story_moment",
    expect.objectContaining({ p_owner: owner, p_content: "Lo hablamos." }),
  );
  expect(m.publish).not.toHaveBeenCalled();
  await m.after.mock.calls[0][0]();
  expect(m.job).toHaveBeenCalledWith(id, owner);
  expect(m.publish).toHaveBeenCalledOnce();
});
it("worker publication failure never rejects a persisted response", async () => {
  m.rpc.mockResolvedValueOnce({
    data: { entryId: id, moment: {} },
    error: null,
  });
  m.publish.mockRejectedValueOnce(new Error("offline"));
  vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(
    (
      await moment(
        request({ requestId, date: "2020-01-02", content: "Saved" }),
        context,
      )
    ).status,
  ).toBe(201);
  await expect(m.after.mock.calls[0][0]()).resolves.toBeUndefined();
});
it.each([
  { content: "" },
  { content: "x".repeat(5001) },
  { date: "2200-01-01" },
  { date: "bad" },
  { requestId: "bad" },
])("rejects invalid response %j", async (patch) =>
  expect(
    (
      await moment(
        request({ requestId, date: "2020-01-02", content: "Saved", ...patch }),
        context,
      )
    ).status,
  ).toBe(400),
);
it("surfaces closed/foreign story conflicts without publishing anything", async () => {
  m.rpc.mockResolvedValueOnce({
    error: { code: "P0001", message: "story_closed" },
  });
  expect(
    (
      await moment(
        request({ requestId, date: "2020-01-02", content: "Saved" }),
        context,
      )
    ).status,
  ).toBe(409);
  expect(m.after).not.toHaveBeenCalled();
});
it("persists daily dismissal for the session owner only", async () => {
  m.results = [{ data: {}, error: null }];
  expect((await preferences(request({ userId: "forged" }))).status).toBe(200);
  expect(m.queries[0].upsert).toHaveBeenCalledWith({
    user_id: owner,
    dismissed_date: diaryToday(),
  });
  m.results = [{ error: { code: "down" } }];
  expect((await preferences(request({}))).status).toBe(500);
});
it("bounds malformed bodies and masks internal failure data", async () => {
  expect(
    await storyBody(
      new Request("https://test.local", { method: "POST", body: "{" }),
    ),
  ).toBeNull();
  expect(await storyBody(request([]))).toBeNull();
  expect(await storyBody(request({ x: "x".repeat(32001) }))).toBeNull();
  expect(await storyBody(request())).toBeNull();
  for (const [error, status] of [
    [{ code: "22023", message: "diary_too_long" }, 400],
    [{ code: "23514" }, 400],
    [{ code: "P0001", message: "request_conflict" }, 409],
    [{ code: "P0001", message: "unexpected_private" }, 500],
  ] as const)
    expect(storyFailure(error).status).toBe(status);
});
