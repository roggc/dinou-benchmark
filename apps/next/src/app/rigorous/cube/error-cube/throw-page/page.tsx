import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function ThrowPageInner() {
  await connection();
  const s = getRigorousState();
  if (s.cubeErrThrowPage) {
    throw new Error("CUBE_ERR_PAGE_BOOM");
  }
  return (
    <div id="cube-err-throw-page-ok" style={{ marginTop: 8 }}>
      Throw Page Healthy! Seq: <span id="cube-err-throw-page-seq">{s.cubeErrThrowPageSeq}</span>
    </div>
  );
}

export default function CubeErrorThrowPage() {
  return (
    <Suspense fallback={<div>Loading throw page...</div>}>
      <ThrowPageInner />
    </Suspense>
  );
}
