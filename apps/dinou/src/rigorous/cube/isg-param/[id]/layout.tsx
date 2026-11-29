import { Suspense, type ReactNode } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getCubeIsgSeq, getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function IsgL2SlotContent({ id }: { id: string }) {
  const s = getRigorousState();
  return (
    <div id="cube-isg-l2-slot-box">
      ISG L2 Slot ({id}) Seq:{" "}
      <span id="cube-isg-l2-slot-seq">{getCubeIsgSeq(s, id, "L2Slot")}</span>
    </div>
  );
}

async function IsgL2DynamicHole({ id }: { id: string }) {
  const ctx = getContext();
  const rawV = ctx?.req?.query?.v;
  const v = typeof rawV === "string" && rawV ? rawV : "0";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-isg-l2-hole">
      ISG L2 Hole ({id}) Seq:{" "}
      <span id="cube-isg-l2-hole-seq">{getCubeIsgSeq(s, id, "L2Hole")}</span> | v:{" "}
      <span id="cube-isg-l2-hole-v">{v}</span>
    </div>
  );
}

export default function CubeIsgParamL2Layout({
  children,
  params,
}: {
  children: ReactNode;
  params: { id: string };
}) {
  const id = params?.id || "unknown";
  const s = getRigorousState();
  return (
    <div id="cube-isg-l2" style={{ border: "1px solid #2e7d32", padding: 10, marginTop: 8 }}>
      <div>
        ISG L2 Param (<span id="cube-isg-l2-id">{id}</span>) Shell Seq:{" "}
        <span id="cube-isg-l2-shell-seq">{getCubeIsgSeq(s, id, "L2Shell")}</span>
      </div>
      <DinouCacheSlot
        id={`cube-isg-l2-slot-${id}`}
        tags={[`cube-isg-l2-slot-tag-${id}`]}
        revalidate={3600}
      >
        <IsgL2SlotContent id={id} />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading ISG L2 hole...</div>}>
        <IsgL2DynamicHole id={id} />
      </Suspense>
      <div id="cube-isg-l2-outlet">{children}</div>
    </div>
  );
}
