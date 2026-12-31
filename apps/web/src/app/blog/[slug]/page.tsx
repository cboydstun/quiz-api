import type { Metadata } from "next";
import { blogPostMetadata, BlogPostView } from "@/views/BlogPostView";

/**
 * Per request: a cached page would go on being served after its post is taken
 * down, and a 404 cached early would greet the first visitor after it comes out.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return blogPostMetadata((await params).slug, "en");
}

export default async function BlogPostPage({ params }: Props) {
  return <BlogPostView slug={(await params).slug} locale="en" />;
}
