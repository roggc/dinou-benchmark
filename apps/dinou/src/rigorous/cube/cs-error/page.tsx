import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousHoleErrorBoundary } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";

function FragileSlotContent() {
  const s = getRigorousState();
  if (s.cubeCsErrFragileShouldThrow) {
    throw new Error("Simulated fragile CacheSlot failure");
  }
  return (
    <div id="cube-cs-fragile-box" style={{ border: "1px dashed #c62828", padding: 8 }}>
      Fragile Slot Seq: <span id="cube-cs-err-fragile-seq">{s.cubeCsErrFragileSeq}</span>
    </div>
  );
}

function HealthySlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-cs-healthy-box" style={{ border: "1px solid #2e7d32", padding: 8, marginTop: 8 }}>
      Healthy Sibling Slot Seq: <span id="cube-cs-err-healthy-seq">{s.cubeCsErrHealthySeq}</span>
    </div>
  );
}

export default function CubeCsErrorPage() {
  const s = getRigorousState();
  return (
    <div id="cube-cs-error-page" style={{ padding: 12 }}>
      <RigorousControls suite="cube-cs-error" />
      <div>
        Host (3600s) Seq: <span id="cube-cs-err-host-seq">{s.cubeCsErrHostSeq}</span>
      </div>
      <RigorousHoleErrorBoundary id="cube-cs-fragile-err-boundary">
        <DinouCacheSlot id="cube-cs-fragile" tags={["cube-cs-fragile-tag"]} revalidate={3600}>
          <FragileSlotContent />
        </DinouCacheSlot>
      </RigorousHoleErrorBoundary>
      <DinouCacheSlot id="cube-cs-healthy" tags={["cube-cs-healthy-tag"]} revalidate={3600}>
        <HealthySlotContent />
      </DinouCacheSlot>
    </div>
  );
}
