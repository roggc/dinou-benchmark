import { Suspense } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import {
  sfBoundLabelAction,
  sfHoleRedirectAction,
  sfImportedAction,
  sfShellFormAction,
} from "./actions";
import { SfShellFormClient, SfSlotActionsClient } from "./sf-client";

function SfPageSlotContent() {
  const s = getRigorousState();
  const boundPage = sfBoundLabelAction.bind(null, "page-bound-item");
  return (
    <SfSlotActionsClient
      slotId="page"
      slotSeq={s.cubeSfPageSlotSeq}
      importedAction={sfImportedAction}
      boundAction={boundPage}
    />
  );
}

async function SfPprDynamicHole() {
  const ctx = getContext();
  const rawV = ctx?.req?.query?.v;
  const v = typeof rawV === "string" && rawV ? rawV : "0";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-sf-hole" style={{ marginTop: 8 }}>
      <div>
        SF PPR Hole Seq: <span id="cube-sf-hole-seq">{s.cubeSfHoleSeq}</span> | v:{" "}
        <span id="cube-sf-hole-v">{v}</span>
      </div>
      <form action={sfHoleRedirectAction as unknown as (fd: FormData) => void} id="sf-hole-redirect-form">
        <input type="hidden" name="reason" value="hole-ok" />
        <button type="submit" id="btn-sf-hole-redirect">
          Redirect From Hole
        </button>
      </form>
    </div>
  );
}

export default function CubeSfInCubePage() {
  const s = getRigorousState();
  return (
    <div id="cube-sf-page" style={{ marginTop: 8 }}>
      <div>
        SF Page Shell Seq: <span id="cube-sf-page-shell-seq">{s.cubeSfPageShellSeq}</span>
      </div>
      <SfShellFormClient action={sfShellFormAction} />
      <DinouCacheSlot
        id="cube-sf-page-slot"
        tags={["cube-sf-page-slot-tag"]}
        revalidate={3600}
      >
        <SfPageSlotContent />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading SF PPR hole...</div>}>
        <SfPprDynamicHole />
      </Suspense>
    </div>
  );
}
