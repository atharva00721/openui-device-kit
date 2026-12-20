import { notFound } from "next/navigation";
import { DocsShell } from "@/components/docs/docs-shell";
import { getDocBySlug } from "@/lib/docs-data";

export default function DocsIndexPage() {
  const page = getDocBySlug("");
  if (!page) notFound();
  return <DocsShell page={page} />;
}
