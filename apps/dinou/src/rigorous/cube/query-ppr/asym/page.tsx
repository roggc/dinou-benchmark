import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { QpSearchParamsReader } from "../qp-client";

async function QpAsymPageDynamicHole() {
  const ctx = getContext();
  const rawTab = ctx?.req?.query?.tab;
  const rawSort = ctx?.req?.query?.sort;
  const tab = typeof rawTab === "string" && rawTab ? rawTab : "default";
  const sort = typeof rawSort === "string" && rawSort ? rawSort : "none";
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

export default function CubeQueryPprAsymPage() {
  const s = getRigorousState();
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
        <QpAsymPageDynamicHole />
      </Suspense>
    </div>
  );
}
