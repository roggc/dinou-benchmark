import { Suspense } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { getCubeQpPageShellState } from "../../next-cached-segments";
import { QpSearchParamsReader } from "./qp-client";

async function QpPageDynamicHole({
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
    <div id="cube-qp-page-hole">
      QP Page Hole Seq: <span id="cube-qp-page-hole-seq">{s.cubeQpPageHoleSeq}</span> | tab:{" "}
      <span id="cube-qp-page-hole-tab">{tab}</span> | sort:{" "}
      <span id="cube-qp-page-hole-sort">{sort}</span>
    </div>
  );
}

export default async function CubeQueryPprPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; sort?: string }>;
}) {
  const s = await getCubeQpPageShellState();
  return (
    <div id="cube-qp-page" style={{ marginTop: 8 }}>
      <div>
        QP Page Shell Seq: <span id="cube-qp-page-shell-seq">{s.cubeQpPageShellSeq}</span>
      </div>
      <RigorousClientProbe id="qp-page" label="QP Page" />
      <Suspense fallback={<div>Loading client sp...</div>}>
        <QpSearchParamsReader />
      </Suspense>
      <Suspense fallback={<div>Loading QP Page hole...</div>}>
        <QpPageDynamicHole searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
