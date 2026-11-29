import { Suspense } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getCubeIsgSeq, getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function IsgPageSlotContent({ id }: { id: string }) {
  const s = getRigorousState();
  return (
    <div id="cube-isg-page-slot-box">
      ISG Page Slot ({id}) Seq:{" "}
      <span id="cube-isg-page-slot-seq">{getCubeIsgSeq(s, id, "PageSlot")}</span>
    </div>
  );
}

async function IsgPageDynamicHole({ id }: { id: string }) {
  const ctx = getContext();
  void ctx?.req?.headers?.["user-agent"];
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-isg-page-hole">
      ISG Page Hole ({id}) Seq:{" "}
      <span id="cube-isg-page-hole-seq">{getCubeIsgSeq(s, id, "PageHole")}</span>
    </div>
  );
}

export default function CubeIsgParamPage({ params }: { params: { id: string } }) {
  const id = params?.id || "unknown";
  const s = getRigorousState();
  return (
    <div id="cube-isg-page">
      <div>
        ISG Page Param (<span id="cube-isg-page-id">{id}</span>) Shell Seq:{" "}
        <span id="cube-isg-page-shell-seq">{getCubeIsgSeq(s, id, "PageShell")}</span>
      </div>
      <DinouCacheSlot
        id={`cube-isg-page-slot-${id}`}
        tags={[`cube-isg-page-slot-tag-${id}`]}
        revalidate={3600}
      >
        <IsgPageSlotContent id={id} />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading ISG page hole...</div>}>
        <IsgPageDynamicHole id={id} />
      </Suspense>
    </div>
  );
}
