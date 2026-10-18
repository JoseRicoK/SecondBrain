// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  transcribe: vi.fn(),
  stop: vi.fn(),
  text: vi.fn(),
  busy: vi.fn(),
  cancel: vi.fn(),
  limit: null as any,
  elapsed: null as any,
}));
vi.mock("@/lib/transcription-client", () => ({
  transcribeAudio: m.transcribe,
  recordingFilename: () => "recording.webm",
}));
vi.mock("@/lib/audio-recording", async (original) => ({
  ...(await original<any>()),
  startLimitedRecording: (r: any, elapsed: any, limit: any) => {
    r.start(1000);
    m.limit = () => {
      limit();
      r.stop();
    };
    m.elapsed = elapsed;
    return m.cancel;
  },
}));
import StoryVoiceInput from "@/components/stories/StoryVoiceInput";
let current: Recorder;
class Recorder {
  state = "inactive";
  mimeType = "audio/webm;codecs=opus";
  onstop: any;
  ondataavailable: any;
  constructor() {
    current = this;
  }
  start() {
    if (this.state !== "inactive") throw new Error("Recorder already started");
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["complete recording"]) });
    this.onstop?.();
  }
}
beforeEach(() => {
  vi.clearAllMocks();
  m.transcribe.mockResolvedValue({ text: "Transcripción completa." });
  vi.stubGlobal("MediaRecorder", Recorder);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: vi
        .fn()
        .mockResolvedValue({ getTracks: () => [{ stop: m.stop }] }),
    },
  });
  URL.createObjectURL = vi.fn(() => "blob:voice");
  URL.revokeObjectURL = vi.fn();
});
function mount() {
  return render(
    <StoryVoiceInput onText={m.text} onBusy={m.busy} disabled={false} />,
  );
}
it("starts once, stops with all chunks and appends transcription without saving automatically", async () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Dictar respuesta" }));
  await screen.findByRole("button", { name: /Detener dictado/ });
  act(() => m.elapsed(23));
  expect(screen.getByRole("button", { name: /00:23/ })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Detener dictado/ }));
  await waitFor(() =>
    expect(m.text).toHaveBeenCalledWith("Transcripción completa."),
  );
  expect(m.transcribe).toHaveBeenCalledOnce();
  expect(m.stop).toHaveBeenCalled();
  expect(m.cancel).toHaveBeenCalled();
  expect(m.busy).toHaveBeenLastCalledWith(false);
});
it("retains failed audio and retries only when requested, allowing download/discard", async () => {
  m.transcribe.mockRejectedValueOnce(new Error("Servicio sin saldo"));
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Dictar respuesta" }));
  await screen.findByRole("button", { name: /Detener dictado/ });
  fireEvent.click(screen.getByRole("button", { name: /Detener dictado/ }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Servicio sin saldo",
  );
  expect(
    screen.getByRole("link", { name: "Descargar grabación" }),
  ).toHaveAttribute("download", "recording.webm");
  fireEvent.click(
    screen.getByRole("button", { name: "Reintentar transcripción" }),
  );
  await waitFor(() => expect(m.text).toHaveBeenCalled());
  expect(m.transcribe.mock.calls[0][0]).toBe(m.transcribe.mock.calls[1][0]);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:voice");
});
it("allows failed audio to be explicitly discarded", async () => {
  m.transcribe.mockRejectedValue(new Error("Falló"));
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Dictar respuesta" }));
  await screen.findByRole("button", { name: /Detener dictado/ });
  fireEvent.click(screen.getByRole("button", { name: /Detener dictado/ }));
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Descartar audio" }));
  expect(screen.queryByRole("link")).toBeNull();
  expect(m.text).not.toHaveBeenCalled();
});
it("releases the microphone on unmount and ignores a late permission response", async () => {
  const first = mount();
  fireEvent.click(screen.getByRole("button", { name: "Dictar respuesta" }));
  await screen.findByRole("button", { name: /Detener dictado/ });
  first.unmount();
  expect(m.stop).toHaveBeenCalled();
  expect(current.state).toBe("inactive");
  let resolve!: (value: any) => void;
  (navigator.mediaDevices.getUserMedia as any).mockImplementationOnce(
    () => new Promise((r) => (resolve = r)),
  );
  const second = mount();
  fireEvent.click(screen.getByRole("button", { name: "Dictar respuesta" }));
  second.unmount();
  await act(async () => resolve({ getTracks: () => [{ stop: m.stop }] }));
  expect(m.stop).toHaveBeenCalledTimes(2);
  expect(m.transcribe).not.toHaveBeenCalled();
});
it("reports microphone rejection and rejects repeated clicks while requesting permission", async () => {
  (navigator.mediaDevices.getUserMedia as any).mockRejectedValue(
    new Error("Denied"),
  );
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Dictar respuesta" }));
  fireEvent.click(screen.getByRole("button", { name: "Dictar respuesta" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "No se pudo acceder al micrófono",
  );
  expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledOnce();
  expect(m.busy).toHaveBeenLastCalledWith(false);
});
it("uses the shared 10-minute stop and ignores a late transcription after unmount", async () => {
  let resolve!: (value: any) => void;
  m.transcribe.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
  const { unmount } = mount();
  fireEvent.click(screen.getByRole("button", { name: "Dictar respuesta" }));
  await screen.findByRole("button", { name: /Detener dictado/ });
  act(() => m.limit());
  await screen.findByText("Transcribiendo…");
  unmount();
  await act(async () => resolve({ text: "Late private text" }));
  expect(m.text).not.toHaveBeenCalled();
});
