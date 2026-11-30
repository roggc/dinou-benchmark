import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousHoleErrorBoundary } from "@/shared/components/rigorous-ui";

async function ThrowingPprHole() {
  const ctx = getContext();
  void ctx?.req?.query;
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

export default function CubeErrorThrowHolePage() {
  const s = getRigorousState();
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
