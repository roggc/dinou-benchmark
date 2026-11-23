import { Suspense } from "react";
import { getContext, noDynamic } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function CubeXzPageStaticSusp() {
  noDynamic();
  await sleep(5);
  const s = getRigorousState();
  return (
    <div id="cube-xz-page-static-susp">
      XZ Page Static Suspense (noDynamic) Seq:{" "}
      <span id="cube-xz-page-static-susp-seq">{s.cubeXzPageStaticSuspSeq}</span>
    </div>
  );
}

async function CubeXzPageHole() {
  const ctx = getContext();
  void ctx?.req?.headers?.["user-agent"];
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-xz-page-hole">
      XZ Page Dynamic Hole Seq: <span id="cube-xz-page-hole-seq">{s.cubeXzPageHoleSeq}</span>
    </div>
  );
}

export default function CubePairXzPage() {
  const s = getRigorousState();
  return (
    <div id="cube-xz-page">
      <div>
        XZ Page PPR Shell (3600s) Seq:{" "}
        <span id="cube-xz-page-shell-seq">{s.cubeXzPageShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading static susp...</div>}>
        <CubeXzPageStaticSusp />
      </Suspense>
      <Suspense fallback={<div id="cube-xz-page-fallback">Loading page hole...</div>}>
        <CubeXzPageHole />
      </Suspense>
    </div>
  );
}
