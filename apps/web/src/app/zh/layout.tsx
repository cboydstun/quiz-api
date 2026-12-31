import type { Metadata } from "next";

/** Stops Chrome translating the page back to English before scripts run. */
export const metadata: Metadata = { other: { google: "notranslate" } };

/**
 * The Chinese pages. `lang` is here as well as on <html>, which
 * `DocumentLanguage` sets only once scripts run.
 */
export default function ChineseLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div lang="zh-Hans" translate="no">
      <p className="m-0 border-b border-line-hairline bg-ink-800 px-4 py-2.5 text-center text-xs leading-normal text-mute-400 sm:px-8 print:hidden">
        FAA 的真实考试使用英文。在练习和模拟考试中，每道题都可以切换为英文显示。
      </p>
      {children}
    </div>
  );
}
