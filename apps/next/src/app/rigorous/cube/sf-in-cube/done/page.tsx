import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function DoneContent() {
  await connection();
  const s = getRigorousState();
  return (
    <div id="cube-sf-done" style={{ marginTop: 8 }}>
      SF Redirect Done! Mutation:{" "}
      <span id="cube-sf-done-mutation">{s.cubeSfLastMutation}</span> | Calls:{" "}
      <span id="cube-sf-done-count">{s.cubeSfCallCount}</span>
    </div>
  );
}

export default function CubeSfDonePage() {
  return (
    <Suspense fallback={<div>Loading done state...</div>}>
      <DoneContent />
    </Suspense>
  );
}
