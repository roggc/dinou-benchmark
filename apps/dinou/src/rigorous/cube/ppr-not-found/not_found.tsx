import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubePprNotFoundView() {
  const s = getRigorousState();
  return (
    <div id="cube-nf-404-view" style={{ border: "1px solid #d32f2f", padding: 10 }}>
      <h2>404 — Cube Segment Not Found</h2>
      <p>
        Not-Found Seq: <span id="cube-nf-404-seq">{s.cubeNf404Seq}</span>
      </p>
    </div>
  );
}
