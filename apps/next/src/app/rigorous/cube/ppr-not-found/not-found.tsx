import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function Nf404Seq() {
  await connection();
  const s = getRigorousState();
  return <span id="cube-nf-404-seq">{s.cubeNf404Seq}</span>;
}

export default function CubePprNotFoundView() {
  return (
    <div id="cube-nf-404-view" style={{ border: "1px solid #d32f2f", padding: 10 }}>
      <h2>404 — Cube Segment Not Found</h2>
      <p>
        Not-Found Seq:{" "}
        <Suspense fallback={<span id="cube-nf-404-seq">100</span>}>
          <Nf404Seq />
        </Suspense>
      </p>
    </div>
  );
}
