import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { fetchTimemapData, setTimemapData } from "./data";
import { FONT_BODY, FONT_UI } from "./panelTheme";

// Three.js and the map component load as a separate chunk, in parallel with the data.
const loadMap = () => import("./TimeMap");
const TimeMap = lazy(loadMap);

type Status = "loading" | "ready" | "error";

// Same theme choice as the map (stored key, else light) so the loading screen matches it.
function prefersLight(): boolean {
  try {
    return localStorage.getItem("tm-theme") !== "dark";
  } catch {
    return true; // storage unavailable
  }
}

function Screen({ children }: { children: React.ReactNode }) {
  const light = prefersLight();
  return (
    <main
      lang="en"
      style={{
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        fontFamily: FONT_BODY,
        background: light ? "#FBF9F2" : "#1E1F22",
        color: light ? "#202124" : "#F7F3E0",
      }}
    >
      <h1 style={{ fontFamily: FONT_UI, fontSize: "1.45rem", fontWeight: 700, margin: 0 }}>5D TimeMap</h1>
      {children}
    </main>
  );
}

const Loading = () => (
  <Screen>
    <p role="status" style={{ margin: 0, fontSize: "0.875rem" }}>
      Loading map data…
    </p>
  </Screen>
);

export default function TimeMapPage() {
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setStatus("loading");
    Promise.all([fetchTimemapData(), loadMap()])
      .then(([payload]) => {
        setTimemapData(payload);
        setStatus("ready");
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : String(e));
        setStatus("error");
      });
  }, []);

  useEffect(load, [load]);

  if (status === "loading") return <Loading />;
  if (status === "error")
    return (
      <Screen>
        <div role="alert" style={{ textAlign: "center", fontSize: "0.875rem", maxWidth: 420 }}>
          <p style={{ margin: "0 0 6px" }}>The map data could not be loaded.</p>
          <p style={{ margin: 0, opacity: 0.85 }}>{error}</p>
        </div>
        <button
          onClick={load}
          style={{ minHeight: 32, padding: "6px 16px", borderRadius: 7, font: "inherit", fontFamily: FONT_UI, fontSize: "0.875rem", cursor: "pointer" }}
        >
          Try again
        </button>
      </Screen>
    );
  return (
    <Suspense fallback={<Loading />}>
      <TimeMap />
    </Suspense>
  );
}
