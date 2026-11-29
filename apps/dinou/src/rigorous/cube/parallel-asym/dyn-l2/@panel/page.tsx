import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubePaPanelMainPage() {
  const s = getRigorousState();
  return (
    <div id="cube-pa-panel" style={{ border: "1px dotted #ef6c00", padding: 6, marginTop: 4 }}>
      Panel Mode: <span id="cube-pa-panel-mode">main</span> | Seq:{" "}
      <span id="cube-pa-panel-seq">{s.cubePaPanelMainSeq}</span>
    </div>
  );
}
