import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function PaPanelMainSeq() {
  await connection();
  const s = getRigorousState();
  return <span id="cube-pa-panel-seq">{s.cubePaPanelMainSeq}</span>;
}

export default function CubePaPanelMainPage() {
  return (
    <div id="cube-pa-panel" style={{ border: "1px dotted #ef6c00", padding: 6, marginTop: 4 }}>
      Panel Mode: <span id="cube-pa-panel-mode">main</span> | Seq:{" "}
      <Suspense fallback={<span id="cube-pa-panel-seq">...</span>}>
        <PaPanelMainSeq />
      </Suspense>
    </div>
  );
}
