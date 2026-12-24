import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { useSession } from "../providers/SessionProvider";

export function useResource<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
) {
  const { user } = useSession();
  const owner = user!.id;
  const loadResource = useEffectEvent(load);
  const [version, setVersion] = useState(0);
  const identity = `${owner}:${key}:${version}`;
  const [state, setState] = useState<{
    key: string;
    data: T | null;
    loading: boolean;
    error: string | null;
  }>({ key: "", data: null, loading: true, error: null });
  useEffect(() => {
    const controller = new AbortController();
    void loadResource(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted)
          setState({ key: identity, data, loading: false, error: null });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({
            key: identity,
            data: null,
            loading: false,
            error:
              error instanceof Error
                ? error.message
                : "No se pudo cargar. Inténtalo de nuevo.",
          });
      });
    return () => controller.abort();
  }, [identity]);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return {
    ...(state.key === identity
      ? state
      : { data: null, loading: true, error: null }),
    reload,
  };
}
