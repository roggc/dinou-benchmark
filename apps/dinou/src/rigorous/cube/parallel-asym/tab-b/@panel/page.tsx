import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubePaPanelTabBPage() {
  const s = getRigorousState();
  return (
    <div id="cube-pa-panel" style={{ border: "1px dotted #00695c", padding: 6, marginTop: 4 }}>
      Panel Mode: <span id="cube-pa-panel-mode">tab-b</span> | Seq:{" "}
      <span id="cube-pa-panel-seq">{s.cubePaPanelTabBSeq}</span>
    </div>
  );
}
