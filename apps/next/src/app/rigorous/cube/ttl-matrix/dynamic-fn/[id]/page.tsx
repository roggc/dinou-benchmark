import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../../rigorous-controls";
import {
  getCubeTtlDynFastState,
  getCubeTtlDynSlowState,
} from "../../../../next-cached-segments";

export function generateStaticParams() {
  return [{ id: "fast" }, { id: "slow" }];
}

async function TtlDynFastSeq() {
  const s = await getCubeTtlDynFastState();
  return <span id="cube-ttl-dyn-seq">{s.cubeTtlDynFastSeq}</span>;
}

async function TtlDynSlowSeq() {
  const s = await getCubeTtlDynSlowState();
  return <span id="cube-ttl-dyn-seq">{s.cubeTtlDynSlowSeq}</span>;
}

async function TtlDynLiveSeq() {
  await connection();
  const s = getRigorousState();
  return <span id="cube-ttl-dyn-seq">{s.cubeTtlDynLiveSeq}</span>;
}

export default async function CubeTtlDynamicFnPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <section id="cube-ttl-dyn-fn" style={{ padding: 12 }}>
      <RigorousControls suite="cube-83-ttl-dyn-fn" />
      <div>
        TTL Dynamic Fn (<span id="cube-ttl-dyn-id">{id}</span>) Seq:{" "}
        {id === "slow" ? (
          <TtlDynSlowSeq />
        ) : id === "fast" ? (
          <Suspense fallback={<span id="cube-ttl-dyn-seq">...</span>}>
            <TtlDynFastSeq />
          </Suspense>
        ) : (
          <Suspense fallback={<span id="cube-ttl-dyn-seq">...</span>}>
            <TtlDynLiveSeq />
          </Suspense>
        )}
      </div>
    </section>
  );
}
