"use client";
import { useEffect, useRef, useState } from "react";
import { FiMic, FiSquare } from "react-icons/fi";
import {
  RECORDING_OPTIONS,
  RECORDING_LIMIT_NOTICE,
  recordingTime,
  startLimitedRecording,
} from "@/lib/audio-recording";
import { recordingFilename, transcribeAudio } from "@/lib/transcription-client";
export default function StoryVoiceInput({
  onText,
  disabled,
  onBusy,
}: {
  onText: (text: string) => void;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
}) {
  const [recording, setRecording] = useState(false),
    [seconds, setSeconds] = useState(0),
    [processing, setProcessing] = useState(false),
    [audio, setAudio] = useState<Blob | null>(null),
    [url, setUrl] = useState<string | null>(null),
    [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null),
    stream = useRef<MediaStream | null>(null),
    cancel = useRef<(() => void) | null>(null),
    alive = useRef(true),
    busy = useRef(false),
    starting = useRef(false),
    callback = useRef(onText),
    busyCallback = useRef(onBusy);
  callback.current = onText;
  busyCallback.current = onBusy;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      cancel.current?.();
      if (recorder.current) {
        recorder.current.onstop = null;
        recorder.current.ondataavailable = null;
        if (recorder.current.state !== "inactive") recorder.current.stop();
      }
      stream.current?.getTracks().forEach((t) => t.stop());
      busyCallback.current(false);
    };
  }, []);
  useEffect(() => {
    if (!audio) {
      setUrl(null);
      return;
    }
    const value = URL.createObjectURL(audio);
    setUrl(value);
    return () => URL.revokeObjectURL(value);
  }, [audio]);
  async function transcribe(blob: Blob) {
    if (busy.current) return;
    busy.current = true;
    setProcessing(true);
    busyCallback.current(true);
    try {
      const result = await transcribeAudio(blob);
      if (alive.current) {
        callback.current(result.text);
        setAudio(null);
        setError(null);
      }
    } catch (e) {
      if (alive.current)
        setError(
          e instanceof Error
            ? e.message
            : "No se pudo transcribir. Puedes reintentarlo o descargar el audio.",
        );
    } finally {
      busy.current = false;
      if (alive.current) {
        setProcessing(false);
        busyCallback.current(false);
      }
    }
  }
  function stop() {
    cancel.current?.();
    if (recorder.current?.state === "recording") recorder.current.stop();
  }
  async function start() {
    if (
      disabled ||
      busy.current ||
      starting.current ||
      audio ||
      recorder.current?.state === "recording"
    )
      return;
    starting.current = true;
    busyCallback.current(true);
    setError(null);
    try {
      const tracks = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        tracks.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = tracks;
      const r = new MediaRecorder(tracks, RECORDING_OPTIONS),
        chunks: Blob[] = [];
      recorder.current = r;
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onstop = () => {
        cancel.current?.();
        tracks.getTracks().forEach((t) => t.stop());
        if (!alive.current) return;
        setRecording(false);
        const blob = new Blob(chunks, {
          type: r.mimeType || chunks[0]?.type || "audio/webm",
        });
        setAudio(blob);
        void transcribe(blob);
      };
      setSeconds(0);
      setRecording(true);
      cancel.current = startLimitedRecording(r, setSeconds, () =>
        setError(RECORDING_LIMIT_NOTICE),
      );
    } catch {
      stream.current?.getTracks().forEach((t) => t.stop());
      if (alive.current) {
        setError("No se pudo acceder al micrófono. Comprueba los permisos.");
        busyCallback.current(false);
      }
    } finally {
      starting.current = false;
    }
  }
  return (
    <div>
      <button
        type="button"
        onClick={recording ? stop : () => void start()}
        disabled={disabled || processing || !!audio}
        className="inline-flex items-center gap-2 rounded-lg border border-purple-200 px-3 py-2 text-xs text-purple-700 disabled:opacity-50"
      >
        {recording ? <FiSquare /> : <FiMic />}
        {recording
          ? `Detener dictado · ${recordingTime(seconds)}`
          : processing
            ? "Transcribiendo…"
            : "Dictar respuesta"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-xs text-rose-700">
          {error}
        </p>
      )}
      {audio && url && (
        <div className="mt-3 space-y-2">
          <audio controls src={url} className="max-w-full" />
          <div className="flex flex-wrap gap-3 text-xs">
            <button
              type="button"
              disabled={processing}
              onClick={() => void transcribe(audio)}
            >
              Reintentar transcripción
            </button>
            <a href={url} download={recordingFilename(audio.type)}>
              Descargar grabación
            </a>
            <button
              type="button"
              disabled={processing}
              onClick={() => {
                setAudio(null);
                setError(null);
              }}
            >
              Descartar audio
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
