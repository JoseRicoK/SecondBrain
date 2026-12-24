import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { AppState, Linking, Platform } from "react-native";
import type { User } from "@supabase/supabase-js";
import { googleAuth } from "../lib/google-sign-in";
import { ensureMobileProfile } from "../lib/profile";
import { nativeAuthRedirect } from "../lib/google-auth";
import { demoMode, supabase } from "../lib/supabase";

type AppUser = Pick<User, "id" | "email" | "user_metadata" | "app_metadata">;
const Context = createContext<{
  user: AppUser | null;
  loading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
  retrySession: () => void;
}>({
  user: null,
  loading: true,
  error: null,
  signOut: async () => {},
  retrySession: () => {},
});
export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(
    demoMode
      ? {
          id: "demo",
          email: "demo@example.invalid",
          user_metadata: { display_name: "Alex" },
          app_metadata: {},
        }
      : null,
  );
  const [loading, setLoading] = useState(!demoMode && !!supabase);
  const [error, setError] = useState<string | null>(
    !demoMode && !supabase ? "No se pudo conectar con LumaDiary." : null,
  );
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (demoMode) return;
    if (!supabase) return;
    let active = true;
    let changed = false;
    let revision = 0;
    let readyOwner: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let profileAbort = new AbortController();
    const receive = (next: AppUser | null) => {
      const version = ++revision;
      clearTimeout(timer);
      profileAbort.abort();
      profileAbort = new AbortController();
      if (!next) {
        readyOwner = null;
        setUser(null);
        setLoading(false);
        setError(null);
        return;
      }
      if (readyOwner === next.id) {
        setUser(next);
        setLoading(false);
        return;
      }
      setUser(null);
      setLoading(true);
      setError(null);
      const signal = profileAbort.signal;
      // Never query Supabase from inside the synchronous auth callback.
      timer = setTimeout(() => {
        void ensureMobileProfile(supabase!, next, signal)
          .then(() => {
            if (active && revision === version) {
              readyOwner = next.id;
              setUser(next);
              setLoading(false);
            }
          })
          .catch((failure) => {
            if (active && revision === version && !signal.aborted) {
              setLoading(false);
              setError((failure as Error).message);
            }
          });
      }, 0);
    };
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        changed = true;
        if (active) receive(session?.user || null);
      },
    );
    void supabase.auth
      .getSession()
      .then(({ data, error: failure }) => {
        if (active && !changed) {
          if (failure) {
            setLoading(false);
            setError("No se pudo recuperar tu sesión. Vuelve a entrar.");
          } else receive(data.session?.user || null);
        }
      })
      .catch(() => {
        if (active) {
          setLoading(false);
          setError("No se pudo recuperar tu sesión. Vuelve a entrar.");
        }
      });
    if (Platform.OS !== "web") {
      void Linking.getInitialURL()
        .then(async (initial) => {
          if (active && initial?.startsWith(nativeAuthRedirect))
            await googleAuth?.complete(initial, nativeAuthRedirect);
        })
        .catch(() => {
          if (active)
            setError(
              "No se pudo completar el acceso con Google. Vuelve a intentarlo.",
            );
        });
    }
    if (Platform.OS !== "web" && AppState.currentState === "active")
      supabase.auth.startAutoRefresh();
    const state = AppState.addEventListener("change", (next) => {
      if (Platform.OS !== "web") {
        if (next === "active") supabase!.auth.startAutoRefresh();
        else supabase!.auth.stopAutoRefresh();
      }
    });
    return () => {
      active = false;
      revision++;
      clearTimeout(timer);
      profileAbort.abort();
      listener.subscription.unsubscribe();
      state.remove();
      supabase!.auth.stopAutoRefresh();
    };
  }, [retry]);
  async function signOut() {
    if (demoMode) {
      setUser(null);
      return;
    }
    const { error } = await supabase!.auth.signOut({ scope: "local" });
    if (error)
      throw new Error("No se pudo cerrar la sesión. Inténtalo de nuevo.");
    setUser(null);
  }
  return (
    <Context.Provider
      value={{
        user,
        loading,
        error,
        signOut,
        retrySession: () => setRetry((value) => value + 1),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useSession = () => useContext(Context);
