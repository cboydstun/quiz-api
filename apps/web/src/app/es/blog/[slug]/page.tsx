import type { Metadata } from "next";
import { blogPostMetadata, BlogPostView } from "@/views/BlogPostView";

/** Per request, for the reasons `/blog/[slug]` gives. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return blogPostMetadata((await params).slug, "es");
}

export default async function SpanishBlogPostPage({ params }: Props) {
  return <BlogPostView slug={(await params).slug} locale="es" />;
}
