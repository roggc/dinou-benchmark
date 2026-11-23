import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousHoleErrorBoundary } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import { getCubePprEdgeShellState } from "../../next-cached-segments";

type EdgeSearchParams = Promise<{ ok?: string; failHole?: string; redirHole?: string }>;

async function PprEdgeHoleA({ searchParams }: { searchParams: EdgeSearchParams }) {
  const sp = await searchParams;
  const okVal = typeof sp?.ok === "string" && sp.ok ? sp.ok : "default-ok";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-ppr-edge-hole-a">
      Hole A OK: <span id="cube-ppr-edge-hole-a-ok">{okVal}</span> | Seq:{" "}
      <span id="cube-ppr-edge-hole-a-seq">{s.cubePprEdgeHoleASeq}</span>
    </div>
  );
}

async function PprEdgeHoleB({ searchParams }: { searchParams: EdgeSearchParams }) {
  const sp = await searchParams;
  await sleep(15);
  if (sp?.redirHole === "1") {
    redirect("/rigorous/ppr");
  }
  if (sp?.failHole === "1") {
    throw new Error("Simulated PPR Hole B crash");
  }
  const s = getRigorousState();
  return (
    <div id="cube-ppr-edge-hole-b">
      Hole B Healthy Seq: <span id="cube-ppr-edge-hole-b-seq">{s.cubePprEdgeHoleBSeq}</span>
    </div>
  );
}

export default async function CubePprHoleEdgePage({
  searchParams,
}: {
  searchParams: EdgeSearchParams;
}) {
  const s = await getCubePprEdgeShellState();
  return (
    <div id="cube-ppr-edge-page" style={{ padding: 12 }}>
      <RigorousControls suite="cube-ppr-edge" />
      <div>
        PPR Edge Shell (3600s) Seq:{" "}
        <span id="cube-ppr-edge-shell-seq">{s.cubePprEdgeShellSeq}</span>
      </div>
      <Suspense fallback={<div id="cube-ppr-edge-fallback-a">Loading hole A...</div>}>
        <PprEdgeHoleA searchParams={searchParams} />
      </Suspense>
      <div id="cube-ppr-edge-hole-b-container">
        <RigorousHoleErrorBoundary id="cube-ppr-edge-hole-b-error">
          <Suspense fallback={<div id="cube-ppr-edge-fallback-b">Loading hole B...</div>}>
            <PprEdgeHoleB searchParams={searchParams} />
          </Suspense>
        </RigorousHoleErrorBoundary>
      </div>
    </div>
  );
}
