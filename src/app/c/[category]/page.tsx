import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Feed } from "@/components/feed/feed";
import { ListSkeleton } from "@/components/ui/empty";
import { getCategoryBySlug } from "@/domain/campaigns/campaigns";
import { VERIFICATION_METHOD_LABELS } from "@/domain/verification/policy";

type Props = PageProps<"/c/[category]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category: slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "Category not found" };
  return { title: `${category.name} questions`, description: category.description };
}

async function Header({ params }: { params: Props["params"] }) {
  const { category: slug } = await params;
  await io();
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();
  return (
    <header className="border-b border-line pb-5">
      <Link href="/explore" className="eyebrow link-quiet">
        Explore
      </Link>
      <h1 className="mt-1.5 text-[26px] font-semibold leading-tight tracking-[-0.015em]">{category.name}</h1>
      <p className="mt-1 max-w-2xl text-[15px] text-ink-soft">{category.description}</p>
      <details className="mt-3 max-w-2xl">
        <summary className="meta link-quiet cursor-pointer">What counts as verified in this field</summary>
        <div className="well mt-2 px-3.5 py-3 text-[13.5px] leading-relaxed">
          <p>{category.verificationGuidance}</p>
          <p className="meta mt-2">
            accepted methods: {category.acceptedMethods.map((method) => VERIFICATION_METHOD_LABELS[method].toLowerCase()).join(", ")} · independent
            corroborations required: {category.minIndependentCorroborations}
          </p>
        </div>
      </details>
    </header>
  );
}

async function CategoryFeed({ params, searchParams }: Props) {
  const { category: slug } = await params;
  return <Feed basePath={`/c/${slug}`} searchParams={searchParams} categorySlug={slug} />;
}

export default function CategoryPage(props: Props) {
  return (
    <div className="container-page max-w-[900px] py-8">
      <Suspense fallback={<ListSkeleton rows={2} />}>
        <Header params={props.params} />
      </Suspense>
      <section aria-label="Questions" className="mt-4">
        <Suspense fallback={<ListSkeleton rows={8} />}>
          <CategoryFeed {...props} />
        </Suspense>
      </section>
    </div>
  );
}
