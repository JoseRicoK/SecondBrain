import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { BackHandler, Platform } from "react-native";

const Context = createContext({
  blocked: false,
  block: (_key: symbol, _active: boolean) => {},
});
export function NavigationProvider({ children }: { children: ReactNode }) {
  const [locks, setLocks] = useState(() => new Set<symbol>());
  const blocked = locks.size > 0;
  useEffect(() => {
    if (!blocked || Platform.OS !== "android") return;
    const listener = BackHandler.addEventListener(
      "hardwareBackPress",
      () => true,
    );
    return () => listener.remove();
  }, [blocked]);
  const block = useCallback((key: symbol, active: boolean) => {
    setLocks((previous) => {
      if (previous.has(key) === active) return previous;
      const next = new Set(previous);
      if (active) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  return (
    <Context.Provider value={{ blocked, block }}>{children}</Context.Provider>
  );
}
export const useNavigationGuard = () => useContext(Context);
export function useNavigationLock(active: boolean) {
  const { block } = useNavigationGuard();
  useEffect(() => {
    if (!active) return;
    const key = Symbol();
    block(key, true);
    return () => block(key, false);
  }, [active, block]);
}
