import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getCubeIsgSeq, getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeIsgL2ShellState, getCubeIsgL2SlotState } from "../../../next-cached-segments";
import { CubeIsgQueryV } from "../query-v";

async function IsgL2SlotContent({ id }: { id: string }) {
  const s = await getCubeIsgL2SlotState(id);
  return (
    <div id="cube-isg-l2-slot-box">
      ISG L2 Slot ({id}) Seq:{" "}
      <span id="cube-isg-l2-slot-seq">{getCubeIsgSeq(s, id, "L2Slot")}</span>
    </div>
  );
}

async function IsgL2DynamicHole({ id }: { id: string }) {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-isg-l2-hole">
      ISG L2 Hole ({id}) Seq:{" "}
      <span id="cube-isg-l2-hole-seq">{getCubeIsgSeq(s, id, "L2Hole")}</span> | v:{" "}
      <CubeIsgQueryV />
    </div>
  );
}

export default async function CubeIsgParamL2Layout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const s = await getCubeIsgL2ShellState(id);
  return (
    <div id="cube-isg-l2" style={{ border: "1px solid #2e7d32", padding: 10, marginTop: 8 }}>
      <div>
        ISG L2 Param (<span id="cube-isg-l2-id">{id}</span>) Shell Seq:{" "}
        <span id="cube-isg-l2-shell-seq">{getCubeIsgSeq(s, id, "L2Shell")}</span>
      </div>
      <IsgL2SlotContent id={id} />
      <Suspense fallback={<div>Loading ISG L2 hole...</div>}>
        <IsgL2DynamicHole id={id} />
      </Suspense>
      <div id="cube-isg-l2-outlet">{children}</div>
    </div>
  );
}
