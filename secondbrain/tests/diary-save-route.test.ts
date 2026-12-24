import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  auth: vi.fn(),
  lookup: vi.fn(),
  save: vi.fn(),
  job: vi.fn(),
  publish: vi.fn(),
  after: vi.fn(),
  db: {} as any,
}));
vi.mock("@/lib/api-auth", () => ({ getRequestUser: m.auth }));
vi.mock("@/lib/supabase", () => ({ getDatabaseClient: () => m.db }));
vi.mock("@/lib/supabase-operations", () => ({
  getEntryByIdForUser: m.lookup,
  saveEntry: m.save,
}));
vi.mock("@/lib/diary-analysis", () => ({
  validDiaryAnalysisDate: (date: unknown) =>
    typeof date === "string" && /^2026-10-\d{2}$/.test(date),
}));
vi.mock("@/lib/diary-analysis-jobs", () => ({
  getAnalysisJob: m.job,
  publishAnalysisJob: m.publish,
  publicAnalysisJob: (job: any) => job && { status: job.status },
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<any>()),
  after: m.after,
}));
import { GET, POST } from "@/app/api/diary/route";
const body = { user_id: "owner", date: "2026-10-16", content: "Mi día" };
const request = (data: unknown = body) =>
  new Request("https://test.local/api/diary", {
    method: "POST",
    body: JSON.stringify(data),
  });
it("exposes the mobile save contract only to authenticated users", async () => {
  m.auth.mockResolvedValueOnce(null);
  expect((await GET(new Request("https://test.local/api/diary"))).status).toBe(
    401,
  );
  const response = await GET(new Request("https://test.local/api/diary"));
  expect(await response.json()).toEqual({ supportsExpectedAbsent: true });
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(m.db.from).not.toHaveBeenCalled();
});
beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ uid: "owner" });
  m.save.mockResolvedValue({ id: "entry", ...body });
  m.job.mockResolvedValue({ status: "queued", secret: "internal" });
  m.publish.mockResolvedValue(undefined);
  m.lookup.mockResolvedValue({
    id: "entry",
    ...body,
    mentioned_people: ["Ana"],
    mentioned_person_ids: ["person"],
  });
  m.db = {
    from: vi.fn(() => m.db),
    select: vi.fn(() => m.db),
    eq: vi.fn(() => m.db),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
  };
});
it("rejects unauthenticated and cross-owner requests before database access", async () => {
  m.auth.mockResolvedValueOnce(null);
  expect((await POST(request())).status).toBe(401);
  expect((await POST(request({ ...body, user_id: "other" }))).status).toBe(403);
  expect(m.save).not.toHaveBeenCalled();
  expect(m.db.from).not.toHaveBeenCalled();
});
it.each([
  { content: 3 },
  { content: "x".repeat(500001) },
  { date: "invalid" },
  { id: 123 },
])("rejects invalid input %j without saving", async (invalid) => {
  expect((await POST(request({ ...body, ...invalid }))).status).toBe(400);
  expect(m.save).not.toHaveBeenCalled();
});
it("handles malformed JSON safely", async () => {
  expect(
    (
      await POST(
        new Request("https://test.local", { method: "POST", body: "{" }),
      )
    ).status,
  ).toBe(403);
});
it("preserves a new mobile draft when an entry was created on another device", async () => {
  m.db.maybeSingle.mockResolvedValue({
    data: { id: "existing", content: "Saved on web", date: body.date },
    error: null,
  });
  const result = await POST(request({ ...body, expected_absent: true }));
  expect(result.status).toBe(409);
  expect(m.save).not.toHaveBeenCalled();
});
it("accepts expected_absent only as a boolean", async () => {
  expect(
    (await POST(request({ ...body, expected_absent: "true" }))).status,
  ).toBe(400);
  expect(m.save).not.toHaveBeenCalled();
});
it("new saves use authenticated owner and strip untrusted mention arrays", async () => {
  const response = await POST(
    request({
      ...body,
      mentioned_people: ["Injected"],
      mentioned_person_ids: ["other"],
    }),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(m.db.eq).toHaveBeenCalledWith("user_id", "owner");
  expect(m.save).toHaveBeenCalledWith({
    id: undefined,
    ...body,
    mentioned_people: [],
    mentioned_person_ids: null,
  });
  expect((await response.json()).analysis).toEqual({ status: "queued" });
});
it("existing edits retain authoritative identities from saved analysis", async () => {
  expect(
    (await POST(request({ ...body, id: "entry", mentioned_people: [] })))
      .status,
  ).toBe(200);
  expect(m.lookup).toHaveBeenCalledWith("entry", "owner");
  expect(m.save).toHaveBeenCalledWith({
    id: "entry",
    ...body,
    mentioned_people: ["Ana"],
    mentioned_person_ids: ["person"],
  });
});
it("does not edit missing or date-mismatched entries", async () => {
  m.lookup.mockResolvedValueOnce(null);
  expect((await POST(request({ ...body, id: "other" }))).status).toBe(404);
  m.lookup.mockResolvedValueOnce({ date: "2026-10-15" });
  expect((await POST(request({ ...body, id: "entry" }))).status).toBe(400);
  expect(m.save).not.toHaveBeenCalled();
});
it("preserves successful save if publication fails and retries after response", async () => {
  m.publish.mockRejectedValue(new Error("Queue offline"));
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(m.after).toHaveBeenCalledTimes(1);
  await m.after.mock.calls[0][0]();
  expect(m.publish).toHaveBeenCalledTimes(2);
  expect(console.warn).toHaveBeenCalledWith(
    "Diary analysis publication pending",
  );
});
it.each(["lookup", "save", "empty-save", "job"])(
  "returns a safe error for %s failure",
  async (failure) => {
    if (failure === "lookup")
      m.db.maybeSingle.mockResolvedValue({
        error: new Error("private database detail"),
      });
    if (failure === "save")
      m.save.mockRejectedValueOnce(new Error("private database detail"));
    if (failure === "empty-save") m.save.mockResolvedValueOnce(null);
    if (failure === "job")
      m.job.mockRejectedValueOnce(new Error("private database detail"));
    const response = await POST(request());
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "No se pudo guardar la entrada",
    });
  },
);
it("rejects an old browser version before a story response can be overwritten", async () => {
  m.lookup.mockResolvedValueOnce({
    id: "entry",
    ...body,
    updated_at: "2026-10-18T12:00:00.123456+00:00",
  });
  const response = await POST(
    request({
      ...body,
      id: "entry",
      updated_at: "2026-10-18T11:00:00.123456+00:00",
    }),
  );
  expect(response.status).toBe(409);
  expect(m.save).not.toHaveBeenCalled();
});
it("retains PostgreSQL microseconds in the guarded diary save and surfaces a concurrent conflict", async () => {
  const version = "2026-10-18T12:00:00.123456+00:00";
  m.lookup.mockResolvedValueOnce({ id: "entry", ...body, updated_at: version });
  m.save.mockRejectedValueOnce(
    Object.assign(new Error("private detail"), { code: "DIARY_CONFLICT" }),
  );
  const response = await POST(
    request({ ...body, id: "entry", updated_at: version }),
  );
  expect(m.save).toHaveBeenCalledWith(
    expect.objectContaining({ updated_at: version }),
  );
  expect(response.status).toBe(409);
  expect(JSON.stringify(await response.json())).not.toContain("private detail");
});
it("allows unchanged base text after metadata-only analysis while guarding against content changes", async () => {
  const current = {
    id: "entry",
    ...body,
    updated_at: "2026-10-18T13:00:00.123456+00:00",
  };
  m.lookup.mockResolvedValue(current);
  const edit = {
    ...body,
    id: "entry",
    content: "Mi texto corregido",
    base_content: body.content,
    updated_at: "2026-10-18T12:00:00Z",
  };
  expect((await POST(request(edit))).status).toBe(200);
  expect(m.save).toHaveBeenCalledWith(
    expect.objectContaining({
      content: edit.content,
      updated_at: current.updated_at,
    }),
  );
  m.save.mockClear();
  m.lookup.mockResolvedValue({
    ...current,
    content: "Una respuesta añadida desde una historia",
  });
  expect((await POST(request(edit))).status).toBe(409);
  expect(m.save).not.toHaveBeenCalled();
});
