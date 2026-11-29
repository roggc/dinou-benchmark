import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function PaPanelTabBSeq() {
  await connection();
  const s = getRigorousState();
  return <span id="cube-pa-panel-seq">{s.cubePaPanelTabBSeq}</span>;
}

export default function CubePaPanelTabBPage() {
  return (
    <div id="cube-pa-panel" style={{ border: "1px dotted #00695c", padding: 6, marginTop: 4 }}>
      Panel Mode: <span id="cube-pa-panel-mode">tab-b</span> | Seq:{" "}
      <Suspense fallback={<span id="cube-pa-panel-seq">...</span>}>
        <PaPanelTabBSeq />
      </Suspense>
    </div>
  );
}
