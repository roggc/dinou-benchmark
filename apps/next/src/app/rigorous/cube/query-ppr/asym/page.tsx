import { Suspense } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeQpAsymPageShellState } from "../../../next-cached-segments";
import { QpSearchParamsReader } from "../qp-client";

async function QpAsymPageDynamicHole({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; sort?: string }>;
}) {
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" && sp.tab ? sp.tab : "default";
  const sort = typeof sp.sort === "string" && sp.sort ? sp.sort : "none";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-qp-asym-page-hole">
      QP Asym Page Hole Seq:{" "}
      <span id="cube-qp-asym-page-hole-seq">{s.cubeQpAsymPageHoleSeq}</span> | tab:{" "}
      <span id="cube-qp-asym-page-hole-tab">{tab}</span> | sort:{" "}
      <span id="cube-qp-asym-page-hole-sort">{sort}</span>
    </div>
  );
}

export default async function CubeQueryPprAsymPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; sort?: string }>;
}) {
  const s = await getCubeQpAsymPageShellState();
  return (
    <div id="cube-qp-asym-page" style={{ marginTop: 8 }}>
      <div>
        QP Asym Page Shell Seq:{" "}
        <span id="cube-qp-asym-page-shell-seq">{s.cubeQpAsymPageShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading client sp...</div>}>
        <QpSearchParamsReader />
      </Suspense>
      <Suspense fallback={<div>Loading QP Asym Page hole...</div>}>
        <QpAsymPageDynamicHole searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
