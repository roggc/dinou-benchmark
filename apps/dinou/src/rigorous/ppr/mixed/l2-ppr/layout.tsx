import type { ReactNode } from "react";
import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "../../../../shared/lib/rigorous-state";
import { RigorousClientProbe } from "../../../../shared/components/rigorous-ui";
import { sleep } from "../../../../shared/lib/data";

async function PprMixedL2DynamicHole() {
  const ctx = getContext();
  const rawUser = ctx?.req?.cookies?.mixed_user;
  const user = typeof rawUser === "string" && rawUser ? rawUser : "mixed-guest";
  await sleep(20);
  const s = getRigorousState();
  return (
    <div id="ppr-mixed-l2-hole">
      L2 PPR Hole Seq: <strong id="ppr-mixed-l2-hole-seq">{s.pprMixedL2HoleSeq}</strong> | User:{" "}
      <span id="ppr-mixed-l2-hole-user">{user}</span>
    </div>
  );
}

export default function PprMixedL2PprLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="ppr-mixed-l2-layout" style={{ border: "1px dashed #ad1457", padding: 10, marginTop: 8 }}>
      <div>
        <strong>Mixed-PPR L2 PPR Layout (ppr=true) Shell Seq:</strong>{" "}
        <span id="ppr-mixed-l2-shell-seq">{s.pprMixedL2ShellSeq}</span>
        <RigorousClientProbe id="ppr-mixed-l2-client" label="Mixed L2 Client" />
      </div>
      <Suspense fallback={<div id="ppr-mixed-fallback-l2-hole">Loading mixed L2 hole...</div>}>
        <PprMixedL2DynamicHole />
      </Suspense>
      <div id="ppr-mixed-l2-outlet">{children}</div>
    </div>
  );
}
