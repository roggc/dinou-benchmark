import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { bumpRigorousKeys, getRigorousState, mutateRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import { sfImportedAction } from "./actions";
import { SfSlotActionsClient } from "./sf-client";

function SfL1SlotContent() {
  const s = getRigorousState();
  const capturedLabel = "l1-inline-closure";
  async function inlineL1ClosureAction(arg: string) {
    "use server";
    const next = bumpRigorousKeys(["cubeSfCallCount"]);
    mutateRigorousState({ cubeSfLastMutation: `${capturedLabel}:${arg}` });
    return {
      ok: true as const,
      result: `${capturedLabel}:${arg}#${next.cubeSfCallCount}`,
    };
  }
  return (
    <SfSlotActionsClient
      slotId="l1"
      slotSeq={s.cubeSfL1SlotSeq}
      importedAction={sfImportedAction}
      boundAction={inlineL1ClosureAction}
    />
  );
}

export default function CubeSfInCubeLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <section id="cube-sf-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-69-sf-in-cube" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          SF L1 Shell Seq: <span id="cube-sf-l1-shell-seq">{s.cubeSfL1ShellSeq}</span>
        </div>
        <RigorousClientProbe id="sf-l1" label="SF L1" />
        <DinouCacheSlot
          id="cube-sf-l1-slot"
          tags={["cube-sf-l1-slot-tag"]}
          revalidate={3600}
        >
          <SfL1SlotContent />
        </DinouCacheSlot>
        <div id="cube-sf-l1-outlet">{children}</div>
      </div>
    </section>
  );
}
