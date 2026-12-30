"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { gql, type TypedDocumentNode } from "@apollo/client";
import { useLazyQuery, useMutation, useQuery } from "@apollo/client/react";
import { useAuth } from "@/contexts/AuthContext";
import { Alert, Button, Checkbox, Panel, TextField } from "@/components/ds";
import { localeOf, returnPath } from "@/lib/i18n/locale";
import type { Message } from "@/lib/i18n/translate";
import { useLocale } from "@/lib/i18n/use-locale";
import {
  claimGoogleState,
  forgetGoogleReturn,
  readGoogleReturn,
  withGoogleState,
} from "@/lib/google-state";
import { rememberDevice, remembersDevice } from "@/lib/token";
import { useHydrated } from "@/lib/use-hydrated";
import { trackEvent } from "@/lib/analytics";
import type { Role, User } from "@/types";

const LOGIN_MUTATION: TypedDocumentNode<LoginResult, LoginVars> = gql`
  mutation Login($email: String!, $password: String!) {
    login(email: $email, password: $password) {
      token
      user {
        id
        username
        email
        role
      }
    }
  }
`;

const GET_GOOGLE_AUTH_URL: TypedDocumentNode<GoogleAuthUrlResult> = gql`
  query GetGoogleAuthUrl {
    getGoogleAuthUrl {
      url
    }
  }
`;

const AUTHENTICATE_WITH_GOOGLE: TypedDocumentNode<
  AuthenticateWithGoogleResult,
  AuthenticateWithGoogleVars
> = gql`
  mutation AuthenticateWithGoogle($code: String!) {
    authenticateWithGoogle(code: $code) {
      token
      user {
        id
        username
        email
        role
      }
    }
  }
`;

const PASSWORD_RESET_AVAILABLE: TypedDocumentNode<{
  passwordResetAvailable: boolean | null;
}> = gql`
  query PasswordResetAvailable {
    passwordResetAvailable
  }
`;

interface AuthPayload {
  token: string;
  user: User;
}

interface LoginResult {
  login: AuthPayload | null;
}
interface LoginVars {
  email: string;
  password: string;
}

interface GoogleAuthUrlResult {
  getGoogleAuthUrl: { url: string } | null;
}

interface AuthenticateWithGoogleResult {
  authenticateWithGoogle: AuthPayload | null;
}
interface AuthenticateWithGoogleVars {
  code: string;
}

const GENERIC_AUTH_ERROR: Message =
  "Login failed. Please check your credentials and try again.";

export default function LoginPage() {
  const [error, setError] = useState("");
  const router = useRouter();
  const hydrated = useHydrated();
  const { t, path, errorText } = useLocale();
  const { user, loading: authLoading, login: authLogin } = useAuth();

  const { data: reset } = useQuery(PASSWORD_RESET_AVAILABLE);
  const [login] = useMutation(LOGIN_MUTATION);
  const [getGoogleAuthUrl] = useLazyQuery(GET_GOOGLE_AUTH_URL);
  const [authenticateWithGoogle] = useMutation(AUTHENTICATE_WITH_GOOGLE);

  // A Google auth code is single-use. Latch it so a re-render (or Strict Mode's
  // double mount) cannot exchange the same code twice.
  const exchangedCodeRef = useRef<string | null>(null);

  const redirectBasedOnRole = useCallback(
    (role: Role) => {
      switch (role) {
        case "SUPER_ADMIN":
        case "ADMIN":
        case "EDITOR":
          router.push("/management");
          break;
        case "USER":
          router.push(returnPath("/quiz"));
          break;
        default:
          setError(t("Invalid user role"));
      }
    },
    [router, t],
  );

  const handleAuthenticationSuccess = useCallback(
    (authData: AuthPayload) => {
      redirectBasedOnRole(authData.user.role);
    },
    [redirectBasedOnRole],
  );

  const handleGoogleAuthentication = useCallback(
    async (code: string) => {
      try {
        const { data } = await authenticateWithGoogle({ variables: { code } });
        const payload = data?.authenticateWithGoogle;
        if (!payload) {
          setError(t("Google authentication failed. Please try again."));
          return;
        }
        await authLogin(payload.token);
        trackEvent("login", { method: "google" });
        handleAuthenticationSuccess(payload);
      } catch (err: unknown) {
        setError(
          errorText(err, "Google authentication failed. Please try again."),
        );
      }
    },
    [
      authenticateWithGoogle,
      authLogin,
      handleAuthenticationSuccess,
      errorText,
      t,
    ],
  );

  // The box decides, not what an earlier visit to this page left behind: it may
  // have been unticked before this code ran. Except on the way back from
  // Google, when the choice made before leaving counts.
  const rememberBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const box = rememberBox.current;
    if (!box) return;
    if (readGoogleReturn()) box.checked = remembersDevice();
    else rememberDevice(box.checked);
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      redirectBasedOnRole(user.role);
    }
  }, [authLoading, user, redirectBasedOnRole]);

  useEffect(() => {
    const search = readGoogleReturn();
    const code = new URLSearchParams(search).get("code");
    if (!code || exchangedCodeRef.current === code) return;
    exchangedCodeRef.current = code;
    // Google only knows the English address. Hand the code to this tab's own
    // language, which exchanges it.
    const own = returnPath("/login");
    if (localeOf(own) !== localeOf(window.location.pathname)) {
      router.replace(own);
      return;
    }
    forgetGoogleReturn();
    if (!claimGoogleState(search)) {
      setError(t("Google authentication failed. Please try again."));
      return;
    }
    handleGoogleAuthentication(code);
  }, [handleGoogleAuthentication, router, t]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    // Read from the form, not held in state: state starts empty, and would wipe
    // what was typed or filled in while the page was loading.
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");

    if (!email || !password) {
      setError(t("Please enter both email and password."));
      return;
    }

    try {
      const result = await login({ variables: { email, password } });
      const payload = result.data?.login;
      if (!payload) {
        // errorPolicy is "all": a rejected login resolves here with the
        // message on `result.error` rather than throwing into the catch.
        // Wrong credentials deliberately stay generic, but a validation
        // failure should say what it was.
        setError(errorText(result.error, GENERIC_AUTH_ERROR));
        return;
      }
      await authLogin(payload.token);
      trackEvent("login", { method: "password" });
      handleAuthenticationSuccess(payload);
    } catch (err: unknown) {
      setError(errorText(err, "An error occurred. Please try again."));
      console.error(err);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      const { data } = await getGoogleAuthUrl();
      const url = data?.getGoogleAuthUrl?.url;
      if (!url) {
        setError(t("Failed to initiate Google Sign-In. Please try again."));
        return;
      }
      window.location.href = withGoogleState(url);
    } catch (err: unknown) {
      setError(t("Failed to initiate Google Sign-In. Please try again."));
      console.error(err);
    }
  };

  // Not held back until it is known who is signed in, which kept the form off
  // the screen until all of the page's code had loaded.
  if (user) {
    return null; // The useEffect hook will handle the redirection
  }

  return (
    <div className="flex justify-center px-4 py-16 sm:px-8 sm:py-24">
      <div className="w-full max-w-form">
        <Panel label={t("Authenticate")} tag="///" padding="lg">
          <h1 className="m-0 mb-6 text-xl font-medium tracking-tight text-bone-100">
            {t("Sign in to continue")}
          </h1>

          {error && (
            <div className="mb-5">
              <Alert tone="abort">{error}</Alert>
            </div>
          )}

          <form method="post" onSubmit={handleSubmit}>
            <TextField
              id="email-address"
              name="email"
              label={t("Email")}
              type="email"
              autoComplete="email"
              required
              placeholder={t("Email address")}
            />
            <TextField
              id="password"
              name="password"
              label={t("Password")}
              type="password"
              autoComplete="current-password"
              required
              placeholder={t("Password")}
            />

            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <Checkbox
                id="remember-me"
                name="remember-me"
                label={t("Remember this device")}
                ref={rememberBox}
                defaultChecked
                onChange={(e) => rememberDevice(e.target.checked)}
              />
              {reset?.passwordResetAvailable && (
                <Link
                  href="/forgot-password"
                  className="text-sm text-mute-400 underline underline-offset-4 transition-fast hover:text-signal"
                >
                  {t("Forgot password?")}
                </Link>
              )}
            </div>

            <Button
              type="submit"
              variant="signal"
              size="md"
              fullWidth
              disabled={!hydrated}
            >
              {t("Sign In")}
            </Button>
          </form>

          <div className="my-6 flex items-center gap-4">
            <div className="h-px flex-1 bg-line-hairline" />
            <span className="label-mono text-mute-500">
              {t("Or continue with")}
            </span>
            <div className="h-px flex-1 bg-line-hairline" />
          </div>

          <Button
            variant="outline"
            size="md"
            fullWidth
            disabled={!hydrated}
            onClick={handleGoogleSignIn}
            icon={
              <Image
                src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
                alt=""
                width={16}
                height={16}
              />
            }
          >
            {t("Sign in with Google")}
          </Button>
          <p className="mt-4 mb-0 text-xs leading-normal text-mute-500">
            {t(
              "Using Google with an existing account replaces its password. From then on, sign in with Google.",
            )}
          </p>
        </Panel>

        <div className="mt-4 text-center">
          <Link
            href={path("/register")}
            className="label-mono text-mute-500 transition-fast hover:text-signal"
          >
            {t("Create a free account")}
          </Link>
        </div>
      </div>
    </div>
  );
}
