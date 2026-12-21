import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { getSupabaseClient, isSupabaseConfigured } from "../lib/supabase";
import { getAccountRole, type AccountRole } from "../lib/auth";

type AuthContextValue = {
  user: User | null;
  role: AccountRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<AccountRole | null>(null);
  const [isLoading, setIsLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    let isActive = true;
    let authEventVersion = 0;
    let roleRequestVersion = 0;
    const client = getSupabaseClient();
    const applySession = (session: Session | null) => {
      const requestVersion = ++roleRequestVersion;
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      setRole(null);
      setError(null);

      if (!currentUser) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      void getAccountRole(currentUser.id)
        .then((accountRole) => {
          if (!isActive || roleRequestVersion !== requestVersion) return;
          setRole(accountRole);
        })
        .catch((roleError: unknown) => {
          if (!isActive || roleRequestVersion !== requestVersion) return;
          setError(
            roleError instanceof Error
              ? roleError.message
              : "Gagal memeriksa peran akun.",
          );
        })
        .finally(() => {
          if (isActive && roleRequestVersion === requestVersion) {
            setIsLoading(false);
          }
        });
    };
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      authEventVersion += 1;
      if (!isActive) return;

      const eventVersion = authEventVersion;
      setTimeout(() => {
        if (isActive && authEventVersion === eventVersion) {
          applySession(session);
        }
      }, 0);
    });
    const initialRequestVersion = authEventVersion;

    void client.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!isActive || authEventVersion !== initialRequestVersion) return;

        if (sessionError) {
          setError(sessionError.message);
          setUser(null);
          setRole(null);
          setIsLoading(false);
        } else {
          applySession(data.session);
        }
      })
      .catch((sessionError: unknown) => {
        if (!isActive || authEventVersion !== initialRequestVersion) return;

        setError(
          sessionError instanceof Error
            ? sessionError.message
            : "Gagal memeriksa sesi autentikasi.",
        );
        setUser(null);
        setRole(null);
        setIsLoading(false);
      });

    return () => {
      isActive = false;
      roleRequestVersion += 1;
      subscription.unsubscribe();
    };
  }, []);

  const value = useMemo(
    () => ({
      user,
      role,
      isAuthenticated: user !== null,
      isLoading,
      error,
    }),
    [user, role, isLoading, error],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider.");
  }
  return context;
}
