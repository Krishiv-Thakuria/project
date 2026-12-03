import type { Metadata } from "next";
import { Suspense } from "react";
import { ModNav } from "@/components/mod/mod-nav";

export const metadata: Metadata = { title: { default: "Moderation", template: "%s · Moderation" }, robots: { index: false, follow: false } };

export default function ModLayout({ children }: LayoutProps<"/mod">) {
  return (
    <div className="container-page max-w-[1000px] py-8">
      <p className="eyebrow">Moderation</p>
      <Suspense fallback={<div className="mt-2 h-[37px] border-b border-line" />}>
        <ModNav />
      </Suspense>
      <div className="mt-6">{children}</div>
    </div>
  );
}
