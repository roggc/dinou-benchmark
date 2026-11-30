import { Suspense } from "react";
import { cookies } from "next/headers";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getZ102PprShellState } from "../../../next-cached-segments";
import { Z102LazyHostClient } from "../lazy-host-client";

async function Z102PprHole() {
  const c = await cookies();
  const user = c.get("z102_user")?.value || "guest";
  await sleep(25);
  const s = getRigorousState();
  return <Z102LazyHostClient token={`ppr:${user}:${s.z102Seq}`} />;
}

export default async function Z102LazyPprPage() {
  const shell = await getZ102PprShellState();
  return (
    <div id="z102-ppr-page">
      <div id="z102-ppr-shell-seq">{`shell:${shell.z102PprShellSeq}`}</div>
      <Suspense fallback={<div id="z102-ppr-hole-fb">Loading Z102 PPR hole...</div>}>
        <Z102PprHole />
      </Suspense>
    </div>
  );
}
