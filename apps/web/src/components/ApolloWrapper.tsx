// src/components/ApolloWrapper.tsx
"use client";

import { localeOf, localePath } from "@/lib/i18n/locale";
import { forgetRuns } from "@/lib/forget-runs";
import { reloadPage } from "@/lib/reload";
import { dropToken, readToken, userIdOf } from "@/lib/token";
import {
  ApolloClient,
  CombinedGraphQLErrors,
  createHttpLink,
  from,
  InMemoryCache,
} from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { ErrorLink } from "@apollo/client/link/error";
import { SetContextLink } from "@apollo/client/link/context";
import { ReactNode, useMemo } from "react";
import { AuthProvider } from "../contexts/AuthContext";

const httpLink = createHttpLink({
  // Same-origin: the GraphQL endpoint is a route handler in this app
  // (src/app/v1/graphql/route.ts), so a relative URI is all that is needed
  // and NEXT_PUBLIC_API_URL only exists to point at a different backend.
  uri: process.env.NEXT_PUBLIC_API_URL || "/v1/graphql",
});

// Apollo Client 4's ContextSetter takes (prevContext, operation) — the reverse
// of v3's setContext((operation, prevContext)). The previous context is the
// first argument now, so `headers` is destructured off it directly.
const authLink = new SetContextLink(({ headers }) => {
  const token = readToken();
  return {
    sentToken: token,
    headers: {
      ...headers,
      authorization: token ? `Bearer ${token}` : "",
      // Which day it is for them, which is what a streak counts. Not stored.
      "x-time-zone": Intl.DateTimeFormat().resolvedOptions().timeZone ?? "",
    },
  };
});

/**
 * Operations that authenticate rather than consume a token. A wrong password
 * is an authentication failure — the server says "Unauthenticated: Invalid
 * credentials", which matches the logout rule below — but there is no stale
 * token to clear and nowhere better to send the user than the page they are
 * already on. Redirecting reloads /login and throws away the error message
 * before it paints, so a typo reads as a broken site. The server strings stay
 * exactly as they are: `auth-contract.test.ts` pins them for the dead-token
 * path, which is a different failure with the same wording.
 */
const AUTHENTICATING_OPERATIONS = new Set(["Login", "AuthenticateWithGoogle"]);

/** The server refused the token this request was sent with. */
function sessionRefused(sent: string | null) {
  const dropped = dropToken(sent);
  // Somebody resetting a password often has a dead session here. Leaving would
  // lose the link they came with.
  if (window.location.pathname === "/reset-password") return;

  const current = readToken();
  if (!current) {
    window.location.href = localePath(
      "/login",
      localeOf(window.location.pathname),
    );
    return;
  }
  // Replaced while the request was on its way: the new one is not in doubt.
  if (!dropped) return;
  // This tab's own session ended, and the browser remembers another.
  if (userIdOf(current) !== userIdOf(sent)) forgetRuns();
  reloadPage();
}

// v4 hands the handler a single `error` rather than separate graphQLErrors /
// networkError fields. GraphQL errors arrive wrapped in CombinedGraphQLErrors,
// which narrows via its static is() and exposes them on `.errors`.
const errorLink = new ErrorLink(({ error, operation }) => {
  if (CombinedGraphQLErrors.is(error)) {
    const isAuthenticating = AUTHENTICATING_OPERATIONS.has(
      operation.operationName ?? "",
    );

    for (const { message, locations, path } of error.errors) {
      console.log(
        `[GraphQL error]: Message: ${message}, Location: ${locations}, Path: ${path}`,
      );
    }
    const refused = error.errors.some(({ message }) =>
      /unauthorized|unauthenticated/i.test(message),
    );
    if (refused && !isAuthenticating && typeof window !== "undefined") {
      const { sentToken } = operation.getContext() as {
        sentToken?: string | null;
      };
      sessionRefused(sentToken ?? null);
    }
    return;
  }
  console.log(`[Network error]: ${error}`);
});

export function ApolloWrapper({ children }: { children: ReactNode }) {
  const client = useMemo(
    () =>
      new ApolloClient({
        link: from([errorLink, authLink, httpLink]),
        cache: new InMemoryCache(),
        defaultOptions: {
          watchQuery: {
            fetchPolicy: "network-only",
            nextFetchPolicy: "cache-first",
            errorPolicy: "all",
          },
          query: {
            fetchPolicy: "network-only",
            errorPolicy: "all",
          },
          mutate: {
            errorPolicy: "all",
          },
        },
      }),
    [],
  );

  return (
    <ApolloProvider client={client}>
      <AuthProvider>{children}</AuthProvider>
    </ApolloProvider>
  );
}
