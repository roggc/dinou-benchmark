import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousControls } from "../../../rigorous-controls";

async function HhhPprHole() {
  const ctx = getContext();
  const tag = typeof ctx?.req?.query?.tag === "string" ? ctx.req.query.tag : "ppr";
  await sleep(10);
  const s = getRigorousState();
  s.cubeHhhPprHoleExecCount = (s.cubeHhhPprHoleExecCount || 0) + 1;
  return (
    <div id="cube-hhh-ppr-hole" data-tag={tag}>
      HHH PPR Hole Seq: <span id="cube-hhh-ppr-hole-seq">{s.cubeHhhPprHoleSeq}</span> | Execs:{" "}
      <span id="cube-hhh-ppr-hole-execs">{s.cubeHhhPprHoleExecCount}</span>
    </div>
  );
}

export default function CubeHhhPprPurePage() {
  const s = getRigorousState();
  return (
    <div id="cube-hhh-ppr" style={{ padding: 12 }}>
      <RigorousControls suite="cube-hhh-ppr" />
      <div>
        HHH PPR Static Shell (3600s) Seq:{" "}
        <span id="cube-hhh-ppr-shell-seq">{s.cubeHhhPprShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading HHH PPR hole...</div>}>
        <HhhPprHole />
      </Suspense>
    </div>
  );
}
