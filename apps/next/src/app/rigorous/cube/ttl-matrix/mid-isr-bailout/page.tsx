import { Suspense } from "react";
import { RigorousHoleErrorBoundary } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../../rigorous-controls";
import { getCubeTtlBailoutCachedState } from "../../../next-cached-segments";

async function TtlBailoutContent() {
  const data = await getCubeTtlBailoutCachedState();
  return (
    <div>
      TTL Mid-ISR Bailout Seq: <span id="cube-ttl-bailout-seq">{data.seq}</span> | Probe:{" "}
      <span id="cube-ttl-bailout-probe">{data.probe}</span>
    </div>
  );
}

export default function CubeTtlMidIsrBailoutPage() {
  return (
    <section id="cube-ttl-bailout" style={{ padding: 12 }}>
      <RigorousControls suite="cube-83-ttl-bailout" />
      <RigorousHoleErrorBoundary id="cube-ttl-bailout-err">
        <Suspense fallback={<div>Loading bailout probe...</div>}>
          <TtlBailoutContent />
        </Suspense>
      </RigorousHoleErrorBoundary>
    </section>
  );
}
