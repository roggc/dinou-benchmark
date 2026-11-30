import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeRcDynCPage() {
  const s = getRigorousState();
  return (
    <div id="cube-rc-dyn-c" style={{ border: "1px solid #d97706", padding: 10 }}>
      <h3>Router Coherence Dynamic C</h3>
      <div>
        RC Dyn C (revalidate=0) Seq: <span id="cube-rc-dyn-c-seq">{s.cubeRcDynCSeq}</span>
      </div>
    </div>
  );
}
