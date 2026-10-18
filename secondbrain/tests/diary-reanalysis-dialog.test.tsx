// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
const mock = vi.hoisted(() => ({
  fetch: vi.fn(),
  denied: vi.fn(),
  updated: vi.fn(),
}));
vi.mock("@/lib/authenticated-fetch", () => ({
  authenticatedFetch: mock.fetch,
}));
import DiaryReanalysisDialog from "@/components/dashboard/DiaryReanalysisDialog";
const user = {
  uid: "22222222-2222-4222-8222-222222222222",
  email: "ana@test.invalid",
  display_name: "Ana",
} as any;
const job = {
  id: "33333333-3333-4333-8333-333333333333",
  userId: user.uid,
  status: "running",
  total: 2,
  done: 0,
  pending: 2,
  failed: 0,
  skipped: 0,
  peoplePending: 1,
  issues: [],
  inFlight: false,
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const view = () =>
  render(
    <DiaryReanalysisDialog
      user={user}
      onDenied={mock.denied}
      onUpdated={mock.updated}
      onClose={() => {}}
    />,
  );
beforeEach(() => {
  mock.fetch.mockReset();
  mock.denied.mockReset();
  mock.updated.mockReset();
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
it("opening only reads counts, never starts AI without the button", async () => {
  mock.fetch.mockResolvedValue(
    json({ eligible: 2, peoplePending: 1, job: null }),
  );
  view();
  await screen.findByText("entradas con texto", { exact: false });
  expect(mock.fetch).toHaveBeenCalledTimes(1);
  expect(mock.fetch.mock.calls[0][1].method).toBeUndefined();
  expect(screen.getByText(/Tiene coste de IA/)).toBeVisible();
});
it("lost start response retries the same request UUID rather than repeating a completed batch", async () => {
  mock.fetch
    .mockResolvedValueOnce(json({ eligible: 2, peoplePending: 1, job: null }))
    .mockRejectedValueOnce(new Error("Red interrumpida"))
    .mockResolvedValueOnce(
      json({ job: { ...job, status: "completed", done: 2, pending: 0 } }),
    );
  view();
  const button = await screen.findByRole("button", {
    name: "Analizar todas las entradas",
  });
  await userEvent.setup().click(button);
  await screen.findByRole("alert");
  await userEvent.setup().click(button);
  await screen.findByText("Proceso finalizado");
  const posts = mock.fetch.mock.calls.filter(
    (call) => call[1].method === "POST",
  );
  expect(posts).toHaveLength(2);
  expect(JSON.parse(posts[0][1].body).requestId).toBe(
    JSON.parse(posts[1][1].body).requestId,
  );
});
it("closing during a provider request preserves server progress and never launches another entry", async () => {
  let finish!: (r: Response) => void;
  mock.fetch
    .mockResolvedValueOnce(json({ eligible: 2, peoplePending: 1, job }))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
  const rendered = view();
  await userEvent
    .setup()
    .click(await screen.findByRole("button", { name: "Reanudar" }));
  await waitFor(() => expect(mock.fetch).toHaveBeenCalledTimes(2));
  rendered.unmount();
  await act(async () => finish(json({ job: { ...job, done: 1, pending: 1 } })));
  expect(mock.fetch).toHaveBeenCalledTimes(2);
  expect(mock.updated).not.toHaveBeenCalled();
});
it("revoked administrator stops the next entry and returns control to the access gate", async () => {
  mock.fetch
    .mockResolvedValueOnce(json({ eligible: 2, peoplePending: 1, job }))
    .mockResolvedValueOnce(json({ error: "Permiso revocado" }, 403));
  view();
  await userEvent
    .setup()
    .click(await screen.findByRole("button", { name: "Reanudar" }));
  await screen.findByRole("alert");
  expect(mock.denied).toHaveBeenCalledOnce();
  expect(mock.fetch).toHaveBeenCalledTimes(2);
});

it("retries status loading explicitly after a failed read", async () => {
  mock.fetch
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(json({ eligible: 2, peoplePending: 1, job: null }));
  view();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "No se pudo cargar el estado",
  );
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: "Reintentar carga" }));
  expect(
    await screen.findByRole("button", { name: "Analizar todas las entradas" }),
  ).toBeEnabled();
  expect(mock.fetch).toHaveBeenCalledTimes(2);
});
it.each(["busy", "failed"])(
  "stops processing on %s without launching another provider call",
  async (reason) => {
    mock.fetch
      .mockResolvedValueOnce(json({ eligible: 2, peoplePending: 1, job }))
      .mockResolvedValueOnce(
        json({
          busy: reason === "busy",
          job: {
            ...job,
            failed: reason === "failed" ? 1 : 0,
            pending: reason === "failed" ? 1 : 2,
            issues:
              reason === "failed"
                ? [{ date: "2026-10-01", code: "provider" }]
                : [],
          },
        }),
      );
    view();
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Reanudar" }));
    expect(
      await screen.findByText(
        reason === "busy"
          ? /Hay una entrada en curso/
          : /Se ha detenido ante un error/,
      ),
    ).toBeVisible();
    expect(mock.fetch).toHaveBeenCalledTimes(2);
    expect(mock.updated).toHaveBeenCalledTimes(1);
  },
);
it.each([true, false])(
  "cancels pending work safely (success %s)",
  async (success) => {
    mock.fetch.mockResolvedValueOnce(
      json({ eligible: 2, peoplePending: 1, job }),
    );
    if (success)
      mock.fetch.mockResolvedValueOnce(
        json({ job: { ...job, status: "canceled" } }),
      );
    else mock.fetch.mockRejectedValueOnce(new Error("offline"));
    view();
    await userEvent
      .setup()
      .click(
        await screen.findByRole("button", { name: "Cancelar pendientes" }),
      );
    if (success) {
      expect(await screen.findByText("Proceso cancelado")).toBeVisible();
      expect(mock.updated).toHaveBeenCalledTimes(1);
    } else {
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "No se pudo cancelar",
      );
      expect(mock.updated).not.toHaveBeenCalled();
    }
    expect(JSON.parse(mock.fetch.mock.calls[1][1].body)).toEqual({
      action: "cancel",
      jobId: job.id,
    });
  },
);
it("pauses after the current entry finishes and never starts the next one", async () => {
  let finish!: (response: Response) => void;
  mock.fetch
    .mockResolvedValueOnce(json({ eligible: 2, peoplePending: 1, job }))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
  view();
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Reanudar" }));
  await user.click(await screen.findByRole("button", { name: "Pausar" }));
  expect(screen.getByText(/Pausa solicitada/)).toBeVisible();
  await act(async () => finish(json({ job: { ...job, done: 1, pending: 1 } })));
  expect(mock.fetch).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("button", { name: "Reanudar" })).toBeEnabled();
});
it("retries failed entries without starting a new job", async () => {
  mock.fetch
    .mockResolvedValueOnce(
      json({
        eligible: 2,
        job: { ...job, status: "completed", failed: 1, pending: 0, done: 1 },
      }),
    )
    .mockResolvedValueOnce(
      json({
        job: { ...job, status: "completed", failed: 0, pending: 0, done: 2 },
      }),
    );
  view();
  await userEvent
    .setup()
    .click(await screen.findByRole("button", { name: "Reintentar fallidas" }));
  await waitFor(() => expect(mock.updated).toHaveBeenCalledTimes(1));
  expect(JSON.parse(mock.fetch.mock.calls[1][1].body)).toEqual({
    action: "retry",
    jobId: job.id,
  });
  expect(mock.fetch).toHaveBeenCalledTimes(2);
});
