import { useTheme } from "./theme";
import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { AppState, Platform, Text, View } from "react-native";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { File } from "expo-file-system";
import { api } from "../lib/data";
import { demoMode } from "../lib/supabase";
import { Button, Notice } from "./ui";

export function VoiceRecorder({
  owner,
  before,
  after,
  disabled,
  onText,
  onBusyChange,
}: {
  owner: string;
  before?: ReactNode;
  after?: ReactNode;
  disabled: boolean;
  onText: (text: string) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { s } = useTheme();
  const [pending, setPending] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const request = useRef(new AbortController());
  const lock = useRef(false);
  const deadline = useRef(0);
  const recorder = useAudioRecorder(
    {
      ...RecordingPresets.HIGH_QUALITY,
      directory: "cache",
      bitRate: 32000,
      web: { ...RecordingPresets.HIGH_QUALITY.web, bitsPerSecond: 32000 },
      numberOfChannels: 1,
    },
    (status) => {
      if (!mounted.current) return;
      if (status.url && status.isFinished) setPending(status.url);
      if (status.hasError)
        setError(
          "La grabación se ha interrumpido. Comprueba el audio antes de continuar.",
        );
    },
  );
  const state = useAudioRecorderState(recorder, 500);
  const attempted = useRef<string | null>(null);
  const submitPending = useEffectEvent((uri: string) => {
    void transcribe(uri);
  });
  useEffect(() => {
    if (!pending || busy || lock.current || attempted.current === pending)
      return;
    attempted.current = pending;
    submitPending(pending);
  }, [pending, busy]);
  useEffect(() => {
    onBusyChange(busy || state.isRecording || (!!pending && !error));
  }, [busy, state.isRecording, pending, error, onBusyChange]);
  useEffect(() => {
    mounted.current = true;
    const activeRequest = new AbortController();
    request.current = activeRequest;
    const listener = AppState.addEventListener("change", (value) => {
      if (value !== "active" && recorder.isRecording)
        void recorder.stop().catch(() => {});
    });
    return () => {
      mounted.current = false;
      listener.remove();
      activeRequest.abort();
    };
  }, [recorder]);
  useEffect(() => {
    if (!state.isRecording) return;
    const timer = setInterval(() => {
      if (
        deadline.current &&
        Date.now() >= deadline.current &&
        recorder.isRecording
      )
        void recorder.stop().catch(() => {});
    }, 500);
    return () => clearInterval(timer);
  }, [state.isRecording, recorder]);
  async function start() {
    if (lock.current || disabled || pending) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted)
        throw new Error(
          "Activa el permiso de micrófono en los ajustes de tu teléfono para grabar.",
        );
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      attempted.current = null;
      deadline.current = Date.now() + 600_000;
      recorder.record({ forDuration: 600 });
    } catch (failure) {
      if (mounted.current) setError((failure as Error).message);
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function stop() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await recorder.stop();
      if (mounted.current) setPending(recorder.uri);
      await setAudioModeAsync({ allowsRecording: false });
    } catch {
      if (mounted.current)
        setError("No se pudo detener la grabación. Inténtalo de nuevo.");
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function transcribe(uri: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      if (Platform.OS === "web") {
        const blob = await (await fetch(uri)).blob();
        if (blob.size > 3 * 1024 * 1024)
          throw new Error("La grabación supera el tamaño permitido.");
        const extension = blob.type.includes("mp4")
          ? "m4a"
          : blob.type.includes("ogg")
            ? "ogg"
            : "webm";
        form.append("file", blob, `recording.${extension}`);
      } else {
        const file = new File(uri);
        if (!file.exists || file.size < 1000)
          throw new Error(
            "La grabación está vacía o es demasiado corta. Graba unos segundos más.",
          );
        if (file.size > 3 * 1024 * 1024)
          throw new Error(
            "La grabación supera el tamaño permitido. Prueba con una grabación más corta.",
          );
        // Expo 58 fetch accepts the File/Blob bytes interface, not { uri } parts.
        form.append("file", file, file.name);
      }
      const result = await api<{ text: string }>("/api/transcribe", owner, {
        method: "POST",
        body: form,
        signal: request.current.signal,
      });
      if (typeof result.text !== "string" || !result.text.trim())
        throw new Error(
          "No se recibió una transcripción. Puedes volver a intentarlo con este audio.",
        );
      if (mounted.current) {
        onText(result.text);
        setPending(null);
        if (Platform.OS !== "web") {
          try {
            await new File(uri).delete();
          } catch {
            /* Transcription is already in the draft; cached audio can expire. */
          }
        }
      }
    } catch (failure) {
      if (mounted.current) setError((failure as Error).message);
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <View style={s.gap}>
      <View style={[s.row, { justifyContent: "center" }]}>
        {before}
        <Button
          title={
            busy
              ? "Transcribiendo…"
              : state.isRecording
                ? "Detener grabación"
                : pending
                  ? "Reintentar transcripción"
                  : "Grabar mi día"
          }
          icon={state.isRecording ? "stop-circle" : "mic"}
          iconOnly
          tone="danger"
          onPress={() =>
            void (state.isRecording
              ? stop()
              : pending
                ? transcribe(pending)
                : start())
          }
          disabled={busy || disabled || demoMode}
        />
        {after}
      </View>
      {state.isRecording && (
        <Text
          accessibilityLiveRegion="polite"
          style={[s.label, { textAlign: "center" }]}
        >
          {Math.floor(state.durationMillis / 60000)}:
          {String(Math.floor(state.durationMillis / 1000) % 60).padStart(
            2,
            "0",
          )}{" "}
          / 10:00
        </Text>
      )}
      {!!error && <Notice error>{error}</Notice>}
      {busy && !!pending && (
        <Text
          accessibilityLiveRegion="polite"
          style={[s.label, { textAlign: "center" }]}
        >
          Transcribiendo tu audio…
        </Text>
      )}
    </View>
  );
}
