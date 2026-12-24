import { useCallback, useEffect, useState } from "react";

export function useTransientNotice(duration = 5000) {
  const [notice, setState] = useState<{ text: string } | null>(null);
  const setNotice = useCallback((text: string | null) => {
    setState(text === null ? null : { text });
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setState(null), duration);
    return () => clearTimeout(timer);
  }, [notice, duration]);
  return [notice?.text ?? null, setNotice] as const;
}
