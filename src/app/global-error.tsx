"use client";

/** Last-resort boundary: replaces the root layout, so it carries its own minimal styles. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#F8F7F2", color: "#20201E", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ maxWidth: 560, margin: "0 auto", padding: "96px 24px" }}>
          <h1 style={{ fontSize: 24, margin: 0 }}>Something went wrong.</h1>
          <p style={{ color: "#55544E", lineHeight: 1.6 }}>The site hit an unexpected error. Please try again.</p>
          <button
            type="button"
            onClick={reset}
            style={{ marginTop: 12, padding: "8px 14px", borderRadius: 6, border: "1px solid #20201E", background: "#20201E", color: "#F8F7F2", fontSize: 14, cursor: "pointer" }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
