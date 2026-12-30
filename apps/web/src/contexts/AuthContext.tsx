// src/contexts/AuthContext.tsx
"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { gql, type TypedDocumentNode } from "@apollo/client";
import { useApolloClient, useQuery } from "@apollo/client/react";
import { clearExam } from "@/lib/exam-session";
import { clearTrailSession } from "@/lib/trail-session";
import { clearAllPendingRuns } from "@/lib/pending-run";
import { reloadPage } from "@/lib/reload";
import {
  clearToken,
  readToken,
  storeToken,
  subscribeToken,
  userIdOf,
} from "@/lib/token";
import type { User } from "@/types";

/** A run that failed to save belongs to whoever is leaving. */
function forgetRuns() {
  clearAllPendingRuns();
  clearExam();
  clearTrailSession();
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  /** Set when asking who is signed in failed, which is not "nobody". */
  error: Error | null | undefined;
  retry: () => void;
  login: (token: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const GET_CURRENT_USER: TypedDocumentNode<GetCurrentUserResult> = gql`
  query GetCurrentUser {
    me {
      id
      username
      email
      role
      # Feeds the navbar's streak chip. Cheap — it is a column on the row the
      # query already reads.
      consecutiveLoginDays
    }
  }
`;

interface GetCurrentUserResult {
  me: User | null;
}

export const AuthProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [token, setToken] = useState<string | null>(null);
  // True until the stored token has been read on the client. Without this,
  // consumers see loading=false with user=null on the first render and
  // redirect to /login before the token is available.
  const [initializing, setInitializing] = useState(true);
  const client = useApolloClient();

  useEffect(() => {
    setToken(readToken());
    setInitializing(false);
  }, []);

  const {
    loading: queryLoading,
    error,
    data,
    refetch,
  } = useQuery(GET_CURRENT_USER, {
    skip: !token,
    fetchPolicy: "network-only",
  });

  // Requests read the stored token, so once another tab has signed somebody
  // else in, this one would go on showing one person and acting as another.
  useEffect(
    () =>
      subscribeToken(() => {
        const next = readToken();
        if (next === token) return;
        if (next && userIdOf(next) === userIdOf(token)) {
          setToken(next);
          return;
        }
        // Somebody was here, and what they left unfinished is theirs.
        if (token) forgetRuns();
        reloadPage();
      }),
    [token],
  );

  // Derived, not copied into state by an effect. A copy is one render late, and
  // in that render `loading` is false with no user, which every protected page
  // takes to mean "send them to /login".
  const user = (token && data?.me) || null;

  const login = useCallback(
    (newToken: string) => {
      storeToken(newToken);
      setToken(newToken);
      refetch();
    },
    [refetch],
  );

  const logout = useCallback(() => {
    clearToken();
    forgetRuns();
    setToken(null);
    client.resetStore();
  }, [client]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading: initializing || queryLoading,
        error: token ? error : null,
        retry: () => void refetch(),
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
