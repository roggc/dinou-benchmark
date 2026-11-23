import { Suspense } from "react";
import { RigorousHoleErrorBoundary } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import {
  getCubeCsErrFragileSlotState,
  getCubeCsErrHealthySlotState,
  getCubeCsErrHostState,
} from "../../next-cached-segments";

async function FragileSlot() {
  const s = await getCubeCsErrFragileSlotState();
  return (
    <div id="cube-cs-fragile-box" style={{ border: "1px dashed #c62828", padding: 8 }}>
      Fragile Slot Seq: <span id="cube-cs-err-fragile-seq">{s.cubeCsErrFragileSeq}</span>
    </div>
  );
}

async function HealthySlot() {
  const s = await getCubeCsErrHealthySlotState();
  return (
    <div id="cube-cs-healthy-box" style={{ border: "1px solid #2e7d32", padding: 8, marginTop: 8 }}>
      Healthy Sibling Slot Seq: <span id="cube-cs-err-healthy-seq">{s.cubeCsErrHealthySeq}</span>
    </div>
  );
}

export default async function CubeCsErrorPage() {
  const s = await getCubeCsErrHostState();
  return (
    <div id="cube-cs-error-page" style={{ padding: 12 }}>
      <RigorousControls suite="cube-cs-error" />
      <div>
        Host (3600s) Seq: <span id="cube-cs-err-host-seq">{s.cubeCsErrHostSeq}</span>
      </div>
      <RigorousHoleErrorBoundary id="cube-cs-fragile-err-boundary">
        <Suspense fallback={null}>
          <FragileSlot />
        </Suspense>
      </RigorousHoleErrorBoundary>
      <HealthySlot />
    </div>
  );
}
