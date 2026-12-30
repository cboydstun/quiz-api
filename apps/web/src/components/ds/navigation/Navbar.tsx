"use client";

import Link from "next/link";
import { useState, type MouseEvent } from "react";
import {
  Bars3Icon,
  MoonIcon,
  SunIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { Button, buttonClass } from "../core/Button";
import { Logo } from "../core/Logo";
import { useLocale } from "@/lib/i18n/use-locale";
import { cn } from "../cn";

export interface NavLinkSpec {
  href: string;
  label: string;
}

export interface NavbarProps {
  links?: NavLinkSpec[];
  activeHref?: string;
  loggedIn?: boolean;
  onAuthClick?: () => void;
  /**
   * Consecutive days answered. Shown in the bar because a streak nobody can
   * see is not a streak — this one was only ever visible on /profile, which
   * is also the only page that used to advance it.
   */
  streakDays?: number;
  /** The page in the other language. */
  language?: {
    href: string;
    code: string;
    name: string;
    lang: string;
    onClick: (event: MouseEvent) => void;
  };
  /** Without a handler there is no switch. */
  theme?: "dark" | "light";
  onThemeClick?: () => void;
  /** Rendered under the bar — used for the auth error strip. */
  banner?: React.ReactNode;
}

function NavLink({
  href,
  label,
  active,
  block = false,
  onNavigate,
}: NavLinkSpec & {
  active: boolean;
  block?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      className={cn(
        "label-mono whitespace-nowrap transition-fast",
        active ? "text-bone-100" : "text-mute-400 hover:text-bone-100",
        block
          ? cn(
              "block border-b border-l-2 border-b-line-hairline px-4 py-3 sm:px-8",
              active
                ? "border-l-signal bg-signal-wash"
                : "border-l-transparent",
            )
          : cn(
              "inline-block border-b py-1.5",
              active ? "border-b-signal" : "border-b-transparent",
            ),
      )}
    >
      {label}
    </Link>
  );
}

/**
 * Sticky 64px bar. The link row collapses behind the menu control where it
 * would not fit, with CSS rather than a matchMedia listener: below `xl` signed
 * out, and below 1360px signed in, when there are up to three more links.
 *
 * The auth button is also a row in that menu, for phones too narrow to hold it
 * in the bar: Sign In below 360px, the wider Sign Out below `sm`. The two
 * breakpoints must stay in step so that exactly one is ever visible. The theme
 * switch does the same below `sm`.
 */
export function Navbar({
  links = [],
  activeHref,
  loggedIn = false,
  onAuthClick,
  streakDays = 0,
  language,
  theme = "dark",
  onThemeClick,
  banner,
}: NavbarProps) {
  const { locale, t, path } = useLocale();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const authLabel = t(loggedIn ? "Sign Out" : "Sign In");
  const themeLabel = t(theme === "dark" ? "Light Mode" : "Dark Mode");
  const ThemeIcon = theme === "dark" ? SunIcon : MoonIcon;
  // Whole class names: Tailwind only emits the ones it can read in the source.
  const row = loggedIn ? "min-[1360px]:flex" : "xl:flex";
  const menu = loggedIn ? "min-[1360px]:hidden" : "xl:hidden";

  return (
    <nav
      lang={locale}
      className="sticky top-0 z-30 border-b border-line-hairline bg-ink-900"
    >
      <div className="mx-auto flex h-16 w-full max-w-shell items-center justify-between gap-2 px-4 sm:gap-6 sm:px-8">
        <Link
          href={path("/")}
          onClick={close}
          className="flex flex-none items-center"
        >
          <Logo />
        </Link>

        <div
          className={cn(
            "hidden min-w-0 flex-1 items-center justify-center gap-6",
            row,
          )}
        >
          {links.map((l) => (
            <NavLink key={l.href} {...l} active={activeHref === l.href} />
          ))}
        </div>

        <div className="flex flex-none items-center gap-2">
          {loggedIn && streakDays > 0 && (
            <span
              title={t("{n} consecutive days answered", { n: streakDays })}
              className="label-mono hidden items-center gap-2 border border-line-hairline px-2.5 py-1.5 text-mute-400 sm:inline-flex"
            >
              <span className="inline-block size-1.5 bg-signal" />
              {streakDays}d
            </span>
          )}
          {language && (
            <Link
              href={language.href}
              lang={language.lang}
              hrefLang={language.lang}
              aria-label={`${language.code}: ${language.name}`}
              title={language.name}
              onClick={(event) => {
                close();
                language.onClick(event);
              }}
              className="hidden h-[34px] items-center border border-line-hairline px-2.5 font-mono text-2xs tracking-mono text-mute-400 transition-fast focus-signal hover:text-bone-100 sm:inline-flex"
            >
              {language.code}
            </Link>
          )}
          {onThemeClick && (
            <button
              type="button"
              aria-label={themeLabel}
              title={themeLabel}
              onClick={onThemeClick}
              className="hidden size-[34px] cursor-pointer items-center justify-center border border-line-hairline text-mute-400 transition-fast focus-signal hover:text-bone-100 sm:inline-flex"
            >
              <ThemeIcon className="size-4 stroke-[1.5]" />
            </button>
          )}
          {!loggedIn && (
            <Link
              href={path("/register")}
              className={buttonClass({
                variant: "ghost",
                size: "sm",
                // Not `hidden xl:inline-flex`: the button's own `inline-flex`
                // comes later in the stylesheet and would win.
                className: "max-xl:hidden",
              })}
            >
              {t("Create Account")}
            </Link>
          )}
          <Button
            variant={loggedIn ? "outline" : "signal"}
            size="sm"
            onClick={onAuthClick}
            className={loggedIn ? "max-sm:hidden" : "max-[360px]:hidden"}
          >
            {authLabel}
          </Button>
          <button
            type="button"
            aria-label={t("Menu")}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className={cn(
              "inline-flex size-[34px] cursor-pointer items-center justify-center border text-bone-100 transition-fast",
              menu,
              open
                ? "border-line-strong bg-ink-600"
                : "border-line-hairline bg-transparent",
            )}
          >
            {open ? (
              <XMarkIcon className="size-4 stroke-[1.5]" />
            ) : (
              <Bars3Icon className="size-4 stroke-[1.5]" />
            )}
          </button>
        </div>
      </div>

      {open && (
        <div className={cn("border-t border-line-hairline bg-ink-800", menu)}>
          {links.map((l) => (
            <NavLink
              key={l.href}
              {...l}
              block
              active={activeHref === l.href}
              onNavigate={close}
            />
          ))}
          {!loggedIn && (
            <NavLink
              href={path("/register")}
              label={t("Create Account")}
              block
              active={activeHref === path("/register")}
              onNavigate={close}
            />
          )}
          {language && (
            <Link
              href={language.href}
              lang={language.lang}
              hrefLang={language.lang}
              onClick={(event) => {
                close();
                language.onClick(event);
              }}
              className="block border-b border-l-2 border-b-line-hairline border-l-transparent px-4 py-3 label-mono text-mute-400 transition-fast hover:text-bone-100 sm:hidden"
            >
              {language.name}
            </Link>
          )}
          {onThemeClick && (
            <button
              type="button"
              onClick={onThemeClick}
              className="block w-full cursor-pointer border-b border-l-2 border-b-line-hairline border-l-transparent px-4 py-3 text-left label-mono text-mute-400 transition-fast hover:text-bone-100 sm:hidden"
            >
              {themeLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              close();
              onAuthClick?.();
            }}
            className={cn(
              "block w-full cursor-pointer border-b border-l-2 border-b-line-hairline border-l-transparent px-4 py-3 text-left label-mono text-mute-400 transition-fast hover:text-bone-100",
              loggedIn ? "sm:hidden" : "min-[360px]:hidden",
            )}
          >
            {authLabel}
          </button>
        </div>
      )}

      {banner}
    </nav>
  );
}
