import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { fetchTimemapData, setTimemapData } from "./data";
import "./timemap.css";

// Three.js and the map component load as a separate chunk, in parallel with the data.
const loadMap = () => import("./TimeMap");
const TimeMap = lazy(loadMap);

type Status = "loading" | "ready" | "error";

// Same theme choice as the map (stored key, else light) so the loading screen matches it.
function storedTheme(): "light" | "dark" {
  try {
    return localStorage.getItem("tm-theme") === "dark" ? "dark" : "light";
  } catch {
    return "light"; // storage unavailable
  }
}

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <main className="tm screen" lang="en" data-theme={storedTheme()}>
      <h1>5D TimeMap</h1>
      {children}
    </main>
  );
}

const Loading = () => (
  <Screen>
    <p role="status">Loading map data…</p>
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
        <div role="alert" style={{ textAlign: "center", maxWidth: 420 }}>
          <p style={{ marginBottom: 6 }}>The map data could not be loaded.</p>
          <p style={{ opacity: 0.85 }}>{error}</p>
        </div>
        <button className="btn" type="button" onClick={load}>Try again</button>
      </Screen>
    );
  return (
    <Suspense fallback={<Loading />}>
      <TimeMap />
    </Suspense>
  );
}
