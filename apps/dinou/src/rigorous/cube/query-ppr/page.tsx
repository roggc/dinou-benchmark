import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { QpSearchParamsReader } from "./qp-client";

async function QpPageDynamicHole() {
  const ctx = getContext();
  const rawTab = ctx?.req?.query?.tab;
  const rawSort = ctx?.req?.query?.sort;
  const tab = typeof rawTab === "string" && rawTab ? rawTab : "default";
  const sort = typeof rawSort === "string" && rawSort ? rawSort : "none";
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

export default function CubeQueryPprPage() {
  const s = getRigorousState();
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
        <QpPageDynamicHole />
      </Suspense>
    </div>
  );
}
