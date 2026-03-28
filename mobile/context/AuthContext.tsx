import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { AUTH_REDIRECT_URL, BACKEND_URL } from "@/src/config";
import { IS_SUPABASE_CONFIGURED, supabase } from "@/src/supabase";

type AuthUser = {
  id: string;
  name: string;
  email: string;
};

type AuthContextValue = {
  user: AuthUser | null;
  accessToken: string | null;
  isAuthReady: boolean;
  hasSeenTutorial: boolean;
  markTutorialSeen: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithMagicLink: (email: string) => Promise<void>;
  signInWithOAuth: (provider: "google" | "apple") => Promise<string | null>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const toAuthUser = (user: User | null): AuthUser | null => {
  if (!user?.email) return null;
  const fullName = (user.user_metadata?.full_name as string | undefined) || "";
  return {
    id: user.id,
    name: fullName || user.email.split("@")[0] || "Aestha User",
    email: user.email,
  };
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [hasSeenTutorial, setHasSeenTutorial] = useState(false);

  const syncTutorialPreference = async (token: string | null) => {
    if (!token) {
      setHasSeenTutorial(false);
      return;
    }
    try {
      const res = await fetch(`${BACKEND_URL}/me/preferences`, {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await res.json().catch(() => ({}));
      const completed = Boolean(json?.preferences?.tutorial_completed);
      setHasSeenTutorial(completed);
    } catch {
      setHasSeenTutorial(false);
    }
  };

  useEffect(() => {
    if (!IS_SUPABASE_CONFIGURED) {
      setIsAuthReady(true);
      return;
    }

    let mounted = true;

    const applySession = (session: Session | null) => {
      if (!mounted) return;
      setUser(toAuthUser(session?.user ?? null));
      setAccessToken(session?.access_token ?? null);
      syncTutorialPreference(session?.access_token ?? null).catch(() => {
        setHasSeenTutorial(false);
      });
      setIsAuthReady(true);
    };

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) {
          setIsAuthReady(true);
          return;
        }
        applySession(data.session);
      })
      .catch(() => {
        setIsAuthReady(true);
      });

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, session) => {
      applySession(session);
    });

    return () => {
      mounted = false;
      authSub.subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    if (!IS_SUPABASE_CONFIGURED) {
      throw new Error("Auth is not configured for this environment.");
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) throw new Error(error.message);
  };

  const signInWithMagicLink = async (email: string) => {
    if (!IS_SUPABASE_CONFIGURED) {
      throw new Error("Auth is not configured for this environment.");
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      throw new Error("Email is required.");
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: normalizedEmail,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: AUTH_REDIRECT_URL,
      },
    });
    if (error) throw new Error(error.message);
  };

  const signInWithOAuth = async (provider: "google" | "apple") => {
    if (!IS_SUPABASE_CONFIGURED) {
      throw new Error("Auth is not configured for this environment.");
    }
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: AUTH_REDIRECT_URL,
        skipBrowserRedirect: true,
      },
    });
    if (error) throw new Error(error.message);
    return data.url ?? null;
  };

  const signUp = async (name: string, email: string, password: string) => {
    if (!IS_SUPABASE_CONFIGURED) {
      throw new Error("Auth is not configured for this environment.");
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!name.trim() || !normalizedEmail || password.length < 6) {
      throw new Error("Name, valid email, and password (6+ chars) are required.");
    }
    const { error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: {
        data: {
          full_name: name.trim(),
        },
      },
    });
    if (error) throw new Error(error.message);
  };

  const sendPasswordReset = async (email: string) => {
    if (!IS_SUPABASE_CONFIGURED) {
      throw new Error("Auth is not configured for this environment.");
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: AUTH_REDIRECT_URL,
    });
    if (error) throw new Error(error.message);
  };

  const updatePassword = async (password: string) => {
    if (!IS_SUPABASE_CONFIGURED) {
      throw new Error("Auth is not configured for this environment.");
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new Error(error.message);
  };

  const signOut = async () => {
    if (!IS_SUPABASE_CONFIGURED) {
      return;
    }
    await supabase.auth.signOut();
  };

  const markTutorialSeen = async () => {
    setHasSeenTutorial(true);
    if (!accessToken) return;
    try {
      await fetch(`${BACKEND_URL}/me/preferences`, {
        method: "PUT",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ tutorial_completed: true }),
      });
    } catch {
      // non-blocking local fallback
    }
  };

  const value = useMemo(
    () => ({
      user,
      accessToken,
      isAuthReady,
      hasSeenTutorial,
      markTutorialSeen,
      signIn,
      signInWithMagicLink,
      signInWithOAuth,
      signUp,
      sendPasswordReset,
      updatePassword,
      signOut,
    }),
    [user, accessToken, isAuthReady, hasSeenTutorial]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return context;
}
