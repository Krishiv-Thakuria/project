import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { Feed } from "@/components/feed/feed";
import { ListSkeleton, PageHeader } from "@/components/ui/empty";
import { listCategoriesWithCounts } from "@/domain/feed/feed";

export const metadata: Metadata = {
  title: "Explore questions",
  description: "Browse open research questions by field: mathematics, computer science, history, health, climate and more.",
};

async function CategoryGrid() {
  await io();
  const categories = await listCategoriesWithCounts();
  return (
    <ul className="grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
      {categories.map((category) => (
        <li key={category.slug} className="bg-raised">
          <Link href={`/c/${category.slug}`} className="block h-full px-4 py-3 transition-colors hover:bg-sunken">
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-[14.5px] font-medium">{category.name}</span>
              <span className="meta tabular-nums">{category.questionCount}</span>
            </span>
            <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{category.description}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <div className="container-page py-8">
      <PageHeader title="Explore" description="Every open question, by field. Each field has its own standard for what counts as verified." />
      <section aria-label="Categories" className="mt-5">
        <Suspense fallback={<ListSkeleton rows={3} />}>
          <CategoryGrid />
        </Suspense>
      </section>
      <section aria-label="All questions" className="mt-8 max-w-[860px]">
        <Suspense fallback={<ListSkeleton rows={10} />}>
          <Feed basePath="/explore" searchParams={searchParams} />
        </Suspense>
      </section>
    </div>
  );
}
