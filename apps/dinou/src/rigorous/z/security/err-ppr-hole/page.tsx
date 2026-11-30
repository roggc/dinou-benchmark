import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousHoleErrorBoundary } from "@/shared/components/rigorous-ui";

async function Z91ThrowingHole() {
  const ctx = getContext();
  const boom = ctx?.req?.query?.boom === "1";
  await sleep(15);
  const s = getRigorousState();
  if (boom || s.z91TriggerErr) {
    throw new Error("SECRET_DB_PASSWORD_LEAK_Z91_PPR_HOLE");
  }
  return <div id="z91-ppr-hole-ok">ppr-hole-ok</div>;
}

export default function Z91ErrPprHolePage() {
  return (
    <div id="z91-ppr-shell">
      <div id="z91-ppr-shell-marker">z91-ppr-shell-ok</div>
      <RigorousHoleErrorBoundary id="z91-ppr-hole-boundary">
        <Suspense fallback={<div>Loading hole...</div>}>
          <Z91ThrowingHole />
        </Suspense>
      </RigorousHoleErrorBoundary>
    </div>
  );
}
