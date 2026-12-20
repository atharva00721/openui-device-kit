import { notFound } from "next/navigation";
import { DocsShell } from "@/components/docs/docs-shell";
import { DOC_PAGES, getDocBySlug } from "@/lib/docs-data";

export function generateStaticParams() {
  return DOC_PAGES.filter((p) => p.slug !== "").map((p) => ({
    slug: p.slug.split("/"),
  }));
}

export default async function DocsSlugPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const page = getDocBySlug(slug.join("/"));
  if (!page) notFound();
  return <DocsShell page={page} />;
}
