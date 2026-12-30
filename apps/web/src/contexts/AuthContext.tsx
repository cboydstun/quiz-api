// src/contexts/AuthContext.tsx
"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { gql, type TypedDocumentNode } from "@apollo/client";
import { useApolloClient, useQuery } from "@apollo/client/react";
import { forgetRuns } from "@/lib/forget-runs";
import { reloadPage } from "@/lib/reload";
import {
  announceSignOut,
  clearToken,
  readToken,
  storeToken,
  subscribeToken,
  userIdOf,
} from "@/lib/token";
import type { User } from "@/types";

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
  /** Who this tab last had signed in. Kept when their session runs out. */
  const owner = useRef<string | null>(null);
  const client = useApolloClient();

  useEffect(() => {
    const stored = readToken();
    owner.current = userIdOf(stored);
    setToken(stored);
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
  // Only then does the page start over: a reload loses a quiz in progress, so
  // a session that ran out, or a first sign-in, is taken up where they are.
  useEffect(() => {
    const startOver = () => {
      forgetRuns();
      reloadPage();
    };
    return subscribeToken(
      () => {
        const next = readToken();
        const nextOwner = userIdOf(next);
        if (next && owner.current && nextOwner !== owner.current) {
          startOver();
          return;
        }
        if (next) owner.current = nextOwner;
        setToken(next);
      },
      (userId) => {
        if (userId === owner.current) startOver();
      },
    );
  }, []);

  // Derived, not copied into state by an effect. A copy is one render late, and
  // in that render `loading` is false with no user, which every protected page
  // takes to mean "send them to /login".
  const user = (token && data?.me) || null;

  const login = useCallback(
    (newToken: string) => {
      storeToken(newToken);
      owner.current = userIdOf(newToken);
      setToken(newToken);
      refetch();
    },
    [refetch],
  );

  const logout = useCallback(() => {
    if (owner.current) announceSignOut(owner.current);
    owner.current = null;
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
