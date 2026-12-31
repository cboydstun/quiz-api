import Link from "next/link";
import ReactMarkdown, { type Components } from "react-markdown";
import { localePath, type Locale } from "@/lib/i18n/locale";

/**
 * A blog post's body. Raw HTML in it is shown as text and unsafe link targets
 * are dropped, which are react-markdown's defaults: do not add rehype-raw.
 *
 * The page's own title is the h1, so a heading in the text starts at h2. Links
 * to the site are written as English addresses in either language.
 */
const TEXT: Components = {
  h1: ({ children }) => <Heading>{children}</Heading>,
  h2: ({ children }) => <Heading>{children}</Heading>,
  h3: ({ children }) => (
    <h3 className="mt-8 mb-3 text-md font-medium text-bone-100">{children}</h3>
  ),
  p: ({ children }) => <p className="my-5">{children}</p>,
  ul: ({ children }) => (
    <ul className="my-5 flex list-disc flex-col gap-2 pl-5">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-5 flex list-decimal flex-col gap-2 pl-5">{children}</ol>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-bone-100">{children}</strong>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-6 border-l-2 border-l-signal pl-5">
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code className="font-mono text-sm text-bone-100">{children}</code>
  ),
  pre: ({ children }) => (
    <pre className="my-6 overflow-x-auto border border-line-hairline p-4">
      {children}
    </pre>
  ),
};

const link = (locale: Locale): Components["a"] =>
  function PostLink({ href = "", children }) {
    const style =
      "text-bone-100 underline underline-offset-4 transition-fast hover:text-signal";
    return href.startsWith("/") && !href.startsWith("//") ? (
      <Link href={localePath(href, locale)} className={style}>
        {children}
      </Link>
    ) : (
      <a href={href} rel="noopener" className={style}>
        {children}
      </a>
    );
  };

const COMPONENTS: Record<Locale, Components> = {
  en: { ...TEXT, a: link("en") },
  es: { ...TEXT, a: link("es") },
  zh: { ...TEXT, a: link("zh") },
};

function Heading({ children }: { children?: React.ReactNode }) {
  return (
    <h2 className="mt-12 mb-4 text-xl font-medium tracking-tight text-bone-100">
      {children}
    </h2>
  );
}

export default function Markdown({
  children,
  locale = "en",
}: {
  children: string;
  locale?: Locale;
}) {
  return (
    <div className="max-w-[68ch] wrap-break-word text-base leading-loose text-mute-400">
      <ReactMarkdown components={COMPONENTS[locale]}>{children}</ReactMarkdown>
    </div>
  );
}
