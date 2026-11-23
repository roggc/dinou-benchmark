import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import {
  getCubeXzPageShellState,
  getCubeXzPageStaticSuspState,
} from "../../../next-cached-segments";

async function CubeXzPageStaticSusp() {
  const s = await getCubeXzPageStaticSuspState();
  return (
    <div id="cube-xz-page-static-susp">
      XZ Page Static Suspense (noDynamic) Seq:{" "}
      <span id="cube-xz-page-static-susp-seq">{s.cubeXzPageStaticSuspSeq}</span>
    </div>
  );
}

async function CubeXzPageHole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-xz-page-hole">
      XZ Page Dynamic Hole Seq: <span id="cube-xz-page-hole-seq">{s.cubeXzPageHoleSeq}</span>
    </div>
  );
}

export default async function CubePairXzPage() {
  const s = await getCubeXzPageShellState();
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
