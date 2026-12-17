import { ImageResponse } from "next/og";

// The picture shown when someone shares the Sema link on WhatsApp, X or LinkedIn.
export const alt = "Sema AI — Msaidizi wako wa AI. Simu moja tu.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(180deg, #24130c 0%, #2e170d 45%, #6b2a14 78%, #b5492a 100%)",
          color: "#f3e6d2",
          padding: "70px 80px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div
            style={{
              width: 90,
              height: 90,
              borderRadius: 45,
              background: "#E2A43A",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
            }}
          >
            {[36, 60, 36].map((h, i) => (
              <div key={i} style={{ width: 12, height: h, borderRadius: 6, background: "#24130C" }} />
            ))}
          </div>
          <div style={{ fontSize: 64, fontWeight: 800 }}>Sema AI</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.1 }}>Msaidizi wako wa AI. Simu moja tu.</div>
          <div style={{ fontSize: 36, color: "#E2A43A" }}>
            Kiswahili · English · Sheng — afya, kilimo, ukweli au uongo
          </div>
        </div>
      </div>
    ),
    size
  );
}
