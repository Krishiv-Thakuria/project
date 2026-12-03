"use client";

import { useEffect, useState } from "react";
import { formatDateTime, relativeTime } from "@/lib/format";

/**
 * Compact relative timestamp ("3h") that keeps itself current. The exact
 * time is always available as a tooltip and to assistive technology.
 */
export function RelativeTime({ date, className, suffix = "" }: { date: string; className?: string; suffix?: string }) {
  const [label, setLabel] = useState(() => relativeTime(date));

  useEffect(() => {
    const timer = window.setInterval(() => setLabel(relativeTime(date)), 20_000);
    return () => window.clearInterval(timer);
  }, [date]);

  return (
    <time dateTime={date} title={formatDateTime(date)} className={className} suppressHydrationWarning>
      {label}
      {label === "now" ? "" : suffix}
    </time>
  );
}
