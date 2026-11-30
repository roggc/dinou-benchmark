import { Suspense } from "react";
import { connection } from "next/server";
import { sleep } from "@/shared/lib/data";
import { getZ99OpsShellState } from "../../next-cached-segments";

async function Z99SlowOpsHole() {
  await connection();
  await sleep(500);
  return <div id="z99-slow-hole">Z99_SLOW_HOLE_DONE</div>;
}

export default async function Z99OpsStreamPage() {
  const shell = await getZ99OpsShellState();
  return (
    <div id="z99-ops-page" style={{ padding: 16 }}>
      <div id="z99-shell-marker">{shell.marker}</div>
      <div id="z99-pad" style={{ display: "none" }}>
        {shell.pad}
      </div>
      <Suspense fallback={<div id="z99-hole-loading">Loading slow ops hole...</div>}>
        <Z99SlowOpsHole />
      </Suspense>
    </div>
  );
}
