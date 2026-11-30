import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeSfPageShellState, getCubeSfPageSlotState } from "../../next-cached-segments";
import { QueryParamSpan } from "../query-param-span";
import {
  sfBoundLabelAction,
  sfHoleRedirectAction,
  sfImportedAction,
  sfShellFormAction,
} from "./actions";
import { SfShellFormClient, SfSlotActionsClient } from "./sf-client";

async function SfPageSlotContent() {
  const s = await getCubeSfPageSlotState();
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
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-sf-hole" style={{ marginTop: 8 }}>
      <div>
        SF PPR Hole Seq: <span id="cube-sf-hole-seq">{s.cubeSfHoleSeq}</span> | v:{" "}
        <QueryParamSpan id="cube-sf-hole-v" name="v" fallback="0" />
      </div>
      <form action={sfHoleRedirectAction} id="sf-hole-redirect-form">
        <input type="hidden" name="reason" value="hole-ok" />
        <button type="submit" id="btn-sf-hole-redirect">
          Redirect From Hole
        </button>
      </form>
    </div>
  );
}

export default async function CubeSfInCubePage() {
  const s = await getCubeSfPageShellState();
  return (
    <div id="cube-sf-page" style={{ marginTop: 8 }}>
      <div>
        SF Page Shell Seq: <span id="cube-sf-page-shell-seq">{s.cubeSfPageShellSeq}</span>
      </div>
      <SfShellFormClient action={sfShellFormAction} />
      <SfPageSlotContent />
      <Suspense fallback={<div>Loading SF PPR hole...</div>}>
        <SfPprDynamicHole />
      </Suspense>
    </div>
  );
}
