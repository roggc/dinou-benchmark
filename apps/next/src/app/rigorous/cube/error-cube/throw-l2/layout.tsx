import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function ThrowL2Inner({ children }: { children: ReactNode }) {
  await connection();
  const s = getRigorousState();
  if (s.cubeErrThrowL2) {
    throw new Error("CUBE_ERR_L2_BOOM");
  }
  return (
    <div id="cube-err-l2-ok" style={{ border: "1px solid #ef6c00", padding: 8, marginTop: 8 }}>
      <div>
        Throw L2 Healthy! Seq: <span id="cube-err-l2-host-seq">{s.cubeErrL2HostSeq}</span>
      </div>
      {children}
    </div>
  );
}

export default function CubeErrorThrowL2Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div>Loading throw L2...</div>}>
      <ThrowL2Inner>{children}</ThrowL2Inner>
    </Suspense>
  );
}
