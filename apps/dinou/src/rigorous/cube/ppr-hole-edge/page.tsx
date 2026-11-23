import { Suspense } from "react";
import { getContext, redirect } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousHoleErrorBoundary } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";

async function PprEdgeHoleA() {
  const ctx = getContext();
  const rawOk = ctx?.req?.query?.ok;
  const okVal = typeof rawOk === "string" && rawOk ? rawOk : "default-ok";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-ppr-edge-hole-a">
      Hole A OK: <span id="cube-ppr-edge-hole-a-ok">{okVal}</span> | Seq:{" "}
      <span id="cube-ppr-edge-hole-a-seq">{s.cubePprEdgeHoleASeq}</span>
    </div>
  );
}

async function PprEdgeHoleB() {
  const ctx = getContext();
  const failHole = ctx?.req?.query?.failHole;
  const redirHole = ctx?.req?.query?.redirHole;
  await sleep(15);
  if (redirHole === "1") {
    return redirect("/rigorous/ppr");
  }
  if (failHole === "1") {
    throw new Error("Simulated PPR Hole B crash");
  }
  const s = getRigorousState();
  return (
    <div id="cube-ppr-edge-hole-b">
      Hole B Healthy Seq: <span id="cube-ppr-edge-hole-b-seq">{s.cubePprEdgeHoleBSeq}</span>
    </div>
  );
}

export default function CubePprHoleEdgePage() {
  const s = getRigorousState();
  return (
    <div id="cube-ppr-edge-page" style={{ padding: 12 }}>
      <RigorousControls suite="cube-ppr-edge" />
      <div>
        PPR Edge Shell (3600s) Seq:{" "}
        <span id="cube-ppr-edge-shell-seq">{s.cubePprEdgeShellSeq}</span>
      </div>
      <Suspense fallback={<div id="cube-ppr-edge-fallback-a">Loading hole A...</div>}>
        <PprEdgeHoleA />
      </Suspense>
      <div id="cube-ppr-edge-hole-b-container">
        <RigorousHoleErrorBoundary id="cube-ppr-edge-hole-b-error">
          <Suspense fallback={<div id="cube-ppr-edge-fallback-b">Loading hole B...</div>}>
            <PprEdgeHoleB />
          </Suspense>
        </RigorousHoleErrorBoundary>
      </div>
    </div>
  );
}
