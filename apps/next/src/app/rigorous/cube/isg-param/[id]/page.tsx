import { Suspense } from "react";
import { connection } from "next/server";
import { getCubeIsgSeq, getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeIsgPageShellState, getCubeIsgPageSlotState } from "../../../next-cached-segments";

export function generateStaticParams() {
  // Only pre-render a neutral warmup param so "alpha" and "beta" remain 100% on-demand ISG
  return [{ id: "warmup" }];
}

async function IsgPageSlotContent({ id }: { id: string }) {
  const s = await getCubeIsgPageSlotState(id);
  return (
    <div id="cube-isg-page-slot-box">
      ISG Page Slot ({id}) Seq:{" "}
      <span id="cube-isg-page-slot-seq">{getCubeIsgSeq(s, id, "PageSlot")}</span>
    </div>
  );
}

async function IsgPageDynamicHole({ id }: { id: string }) {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-isg-page-hole">
      ISG Page Hole ({id}) Seq:{" "}
      <span id="cube-isg-page-hole-seq">{getCubeIsgSeq(s, id, "PageHole")}</span>
    </div>
  );
}

export default async function CubeIsgParamPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const s = await getCubeIsgPageShellState(id);
  return (
    <div id="cube-isg-page">
      <div>
        ISG Page Param (<span id="cube-isg-page-id">{id}</span>) Shell Seq:{" "}
        <span id="cube-isg-page-shell-seq">{getCubeIsgSeq(s, id, "PageShell")}</span>
      </div>
      <IsgPageSlotContent id={id} />
      <Suspense fallback={<div>Loading ISG page hole...</div>}>
        <IsgPageDynamicHole id={id} />
      </Suspense>
    </div>
  );
}
