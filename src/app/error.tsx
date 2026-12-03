"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="container-page max-w-[640px] py-20">
      <p className="meta">Something went wrong</p>
      <h1 className="mt-2 text-[26px] font-semibold tracking-[-0.015em]">We could not load this page.</h1>
      <p className="mt-2 text-[15px] text-ink-soft">The problem is on our side. Trying again usually works.</p>
      {error.digest ? <p className="meta mt-2">reference {error.digest}</p> : null}
      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={reset}>
          Try again
        </button>
        <Link href="/" className="btn btn-secondary">
          Go home
        </Link>
      </div>
    </div>
  );
}
