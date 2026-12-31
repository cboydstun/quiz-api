import type { Metadata } from "next";
import { blogIndexMetadata, BlogIndexView } from "@/views/BlogIndexView";

/** Per request, for the reason `/practice` gives: a build may have no database. */
export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return blogIndexMetadata("en");
}

export default function BlogPage() {
  return <BlogIndexView locale="en" />;
}
