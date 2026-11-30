import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function TriggerErrInner() {
  await connection();
  const s = getRigorousState();
  if (s.cubeErTriggerErr) {
    throw new Error("ER error slot test");
  }
  return <div id="cube-er-trigger-ok">ER Trigger Error Healthy</div>;
}

export default function CubeErTriggerErrPage() {
  return (
    <Suspense fallback={<div>Loading trigger-err...</div>}>
      <TriggerErrInner />
    </Suspense>
  );
}
