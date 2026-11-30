import { Suspense, type ReactNode } from "react";
import { getContext, Link } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";

function QpL1SlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-qp-l1-slot-box">
      QP L1 Slot Seq: <span id="cube-qp-l1-slot-seq">{s.cubeQpL1SlotSeq}</span>
    </div>
  );
}

async function QpL1DynamicHole() {
  const ctx = getContext();
  const rawTab = ctx?.req?.query?.tab;
  const tab = typeof rawTab === "string" && rawTab ? rawTab : "default";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-qp-l1-hole">
      QP L1 Hole Seq: <span id="cube-qp-l1-hole-seq">{s.cubeQpL1HoleSeq}</span> | tab:{" "}
      <span id="cube-qp-l1-hole-tab">{tab}</span>
    </div>
  );
}

export default function CubeQueryPprLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <section id="cube-qp-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-71-query-ppr" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          QP L1 Shell Seq: <span id="cube-qp-l1-shell-seq">{s.cubeQpL1ShellSeq}</span>
        </div>
        <RigorousClientProbe id="qp-l1" label="QP L1" />
        <nav style={{ display: "flex", gap: 12, marginTop: 8, flexWrap: "wrap" }}>
          <Link id="link-qp-overview" href="/rigorous/cube/query-ppr?tab=overview&sort=asc">
            Overview (asc)
          </Link>
          <Link id="link-qp-metrics" href="/rigorous/cube/query-ppr?tab=metrics&sort=desc">
            Metrics (desc)
          </Link>
          <Link id="link-qp-asym-alpha" href="/rigorous/cube/query-ppr/asym?tab=alpha&sort=up">
            Asym Alpha
          </Link>
          <Link id="link-qp-asym-beta" href="/rigorous/cube/query-ppr/asym?tab=beta&sort=down">
            Asym Beta
          </Link>
        </nav>
        <DinouCacheSlot
          id="cube-qp-l1-slot"
          tags={["cube-qp-l1-slot-tag"]}
          revalidate={3600}
        >
          <QpL1SlotContent />
        </DinouCacheSlot>
        <Suspense fallback={<div>Loading QP L1 hole...</div>}>
          <QpL1DynamicHole />
        </Suspense>
        <div id="cube-qp-l1-outlet">{children}</div>
      </div>
    </section>
  );
}
