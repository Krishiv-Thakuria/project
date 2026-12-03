import { ImageResponse } from "next/og";
import { brand } from "@/config/brand";
import { palette } from "@/config/theme";

export const OG_SIZE = { width: 1200, height: 630 };

/** Shared Open Graph card: label, large title, footer stats. Text only, on paper. */
export function ogCard({ label, title, footer, simulated = false }: { label: string; title: string; footer: string[]; simulated?: boolean }) {
  const size = title.length > 110 ? 46 : title.length > 70 ? 54 : 64;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: palette.paper,
          color: palette.ink,
          padding: "64px 72px",
          borderTop: `14px solid ${palette.accent}`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 26 }}>
          <div style={{ display: "flex", color: palette.accent, fontWeight: 700, letterSpacing: 1 }}>{label.toUpperCase()}</div>
          {simulated ? (
            <div style={{ display: "flex", border: `2px dashed ${palette.muted}`, color: palette.muted, padding: "4px 14px", fontSize: 22 }}>DEMONSTRATION DATA</div>
          ) : null}
        </div>
        <div style={{ display: "flex", fontSize: size, fontWeight: 700, lineHeight: 1.12, letterSpacing: -1.5 }}>
          {title.length > 170 ? `${title.slice(0, 168)}…` : title}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", fontSize: 26, color: palette.muted }}>
          <div style={{ display: "flex", gap: 36 }}>
            {footer.map((item) => (
              <div key={item} style={{ display: "flex" }}>
                {item}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", color: palette.ink, fontWeight: 700, fontSize: 30 }}>{brand.name}</div>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
