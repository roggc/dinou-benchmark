import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { Z102LazyHostClient } from "../lazy-host-client";

async function Z102PprHole() {
  const ctx = getContext();
  const user = String(ctx?.req?.cookies?.z102_user || "guest");
  await sleep(25);
  const s = getRigorousState();
  return <Z102LazyHostClient token={`ppr:${user}:${s.z102Seq}`} />;
}

export default function Z102LazyPprPage() {
  const s = getRigorousState();
  return (
    <div id="z102-ppr-page">
      <div id="z102-ppr-shell-seq">{`shell:${s.z102PprShellSeq}`}</div>
      <Suspense fallback={<div id="z102-ppr-hole-fb">Loading Z102 PPR hole...</div>}>
        <Z102PprHole />
      </Suspense>
    </div>
  );
}
