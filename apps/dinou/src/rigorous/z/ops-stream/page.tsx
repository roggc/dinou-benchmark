import { Suspense } from "react";
import { getContext } from "dinou";
import { sleep } from "@/shared/lib/data";

async function Z99SlowOpsHole() {
  const ctx = getContext();
  void ctx?.req?.query;
  await sleep(500);
  return <div id="z99-slow-hole">Z99_SLOW_HOLE_DONE</div>;
}

export default function Z99OpsStreamPage() {
  const pad = "Z99_PAD_CHUNK_".repeat(320);
  return (
    <div id="z99-ops-page" style={{ padding: 16 }}>
      <div id="z99-shell-marker">Z99_PPR_SHELL_START</div>
      <div id="z99-pad" style={{ display: "none" }}>
        {pad}
      </div>
      <Suspense fallback={<div id="z99-hole-loading">Loading slow ops hole...</div>}>
        <Z99SlowOpsHole />
      </Suspense>
    </div>
  );
}
