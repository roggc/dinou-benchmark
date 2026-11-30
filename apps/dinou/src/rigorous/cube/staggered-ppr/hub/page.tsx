import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeStaggeredHubPage() {
  const s = getRigorousState();
  return (
    <div id="cube-stag-hub" style={{ marginTop: 8 }}>
      Staggered Hub Seq: <span id="cube-stag-hub-seq">{s.cubeStagHubSeq}</span>
    </div>
  );
}
