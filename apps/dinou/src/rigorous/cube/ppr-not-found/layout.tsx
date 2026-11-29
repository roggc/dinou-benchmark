import { Suspense, type ReactNode } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousControls } from "../../rigorous-controls";

async function NfL1DynamicHole() {
  const ctx = getContext();
  void ctx?.req?.headers?.["user-agent"];
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-nf-l1-hole">
      NF L1 Hole Seq: <span id="cube-nf-l1-hole-seq">{s.cubeNfL1HoleSeq}</span>
    </div>
  );
}

export default function CubePprNotFoundLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-nf-l1" style={{ border: "2px solid #880e4f", padding: 12 }}>
      <RigorousControls suite="cube-ppr-not-found" />
      <div>
        NF L1 PPR Shell (3600s) Seq: <span id="cube-nf-l1-shell-seq">{s.cubeNfL1ShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading NF L1 hole...</div>}>
        <NfL1DynamicHole />
      </Suspense>
      <div id="cube-nf-l1-outlet">{children}</div>
    </div>
  );
}
