import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../../rigorous-controls";

export default function CubeTtlDynamicFnPage({ params }: { params?: { id?: string } }) {
  const id = params?.id ?? "unknown";
  const s = getRigorousState();
  const seq =
    id === "fast"
      ? s.cubeTtlDynFastSeq
      : id === "slow"
        ? s.cubeTtlDynSlowSeq
        : s.cubeTtlDynLiveSeq;
  return (
    <section id="cube-ttl-dyn-fn" style={{ padding: 12 }}>
      <RigorousControls suite="cube-83-ttl-dyn-fn" />
      <div>
        TTL Dynamic Fn (<span id="cube-ttl-dyn-id">{id}</span>) Seq:{" "}
        <span id="cube-ttl-dyn-seq">{seq}</span>
      </div>
    </section>
  );
}
