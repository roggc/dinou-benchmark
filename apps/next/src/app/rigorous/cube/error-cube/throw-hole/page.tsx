import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousHoleErrorBoundary } from "@/shared/components/rigorous-ui";
import { getCubeErrThrowHoleShellState } from "../../../next-cached-segments";

async function ThrowingPprHole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  if (s.cubeErrThrowHole) {
    throw new Error("CUBE_ERR_HOLE_BOOM");
  }
  return (
    <div id="cube-err-throw-hole-ok">
      Throw Hole Healthy! Seq: <span id="cube-err-throw-hole-seq">{s.cubeErrThrowHoleSeq}</span>
    </div>
  );
}

export default async function CubeErrorThrowHolePage() {
  const s = await getCubeErrThrowHoleShellState();
  return (
    <div id="cube-err-throw-hole-page" style={{ marginTop: 8 }}>
      <div>
        Throw Hole Shell Seq:{" "}
        <span id="cube-err-throw-hole-shell-seq">{s.cubeErrThrowHoleShellSeq}</span>
      </div>
      <RigorousHoleErrorBoundary id="cube-err-hole-boundary">
        <Suspense fallback={<div>Loading fragile PPR hole...</div>}>
          <ThrowingPprHole />
        </Suspense>
      </RigorousHoleErrorBoundary>
    </div>
  );
}
