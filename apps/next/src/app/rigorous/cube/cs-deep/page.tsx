import { Suspense } from "react";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import {
  getCubeCsDeepHostState,
  getCubeCsDeepInnerState,
  getCubeCsDeepMiddleState,
  getCubeCsDeepOuterState,
  getCubeCsDeepTtlInnerFastState,
  getCubeCsDeepTtlMiddleState,
  getCubeCsDeepTtlOuterState,
} from "../../next-cached-segments";

async function CsDeepInnerSlot() {
  const s = await getCubeCsDeepInnerState();
  return (
    <div id="cube-cs-deep-inner" style={{ border: "1px dotted #1565c0", padding: 6, marginTop: 6 }}>
      Inner (3600s) Seq: <span id="cube-cs-deep-inner-seq">{s.cubeCsDeepInnerSeq}</span>
      <RigorousClientProbe id="cube-cs-deep-inner-client" label="CS Deep Inner Client" />
    </div>
  );
}

async function CsDeepMiddleSlot() {
  const s = await getCubeCsDeepMiddleState();
  return (
    <div id="cube-cs-deep-middle" style={{ border: "1px dashed #2e7d32", padding: 8, marginTop: 6 }}>
      Middle (3600s) Seq: <span id="cube-cs-deep-middle-seq">{s.cubeCsDeepMiddleSeq}</span>
      <RigorousClientProbe id="cube-cs-deep-middle-client" label="CS Deep Middle Client" />
      <CsDeepInnerSlot />
    </div>
  );
}

async function CsDeepOuterSlot() {
  const s = await getCubeCsDeepOuterState();
  return (
    <div id="cube-cs-deep-outer" style={{ border: "2px solid #6a1b9a", padding: 10, marginTop: 8 }}>
      Outer (3600s) Seq: <span id="cube-cs-deep-outer-seq">{s.cubeCsDeepOuterSeq}</span>
      <RigorousClientProbe id="cube-cs-deep-outer-client" label="CS Deep Outer Client" />
      <CsDeepMiddleSlot />
    </div>
  );
}

async function CsDeepTtlInnerFastSlot() {
  const s = await getCubeCsDeepTtlInnerFastState();
  return (
    <div id="cube-cs-deep-ttl-inner-fast">
      TTL Inner Fast (1s) Seq:{" "}
      <span id="cube-cs-deep-ttl-inner-fast-seq">{s.cubeCsDeepTtlInnerFastSeq}</span>
    </div>
  );
}

async function CsDeepTtlMiddleSlot() {
  const s = await getCubeCsDeepTtlMiddleState();
  return (
    <div id="cube-cs-deep-ttl-middle" style={{ border: "1px dashed #ef6c00", padding: 6, marginTop: 6 }}>
      TTL Middle (3600s) Seq:{" "}
      <span id="cube-cs-deep-ttl-middle-seq">{s.cubeCsDeepTtlMiddleSeq}</span>
      <Suspense fallback={null}>
        <CsDeepTtlInnerFastSlot />
      </Suspense>
    </div>
  );
}

async function CsDeepTtlOuterSlot() {
  const s = await getCubeCsDeepTtlOuterState();
  return (
    <div id="cube-cs-deep-ttl-outer" style={{ border: "1px solid #d84315", padding: 8, marginTop: 8 }}>
      TTL Outer (3600s) Seq:{" "}
      <span id="cube-cs-deep-ttl-outer-seq">{s.cubeCsDeepTtlOuterSeq}</span>
      <CsDeepTtlMiddleSlot />
    </div>
  );
}

export default async function CubeCsDeepPage() {
  const s = await getCubeCsDeepHostState();
  return (
    <div id="cube-cs-deep-page" style={{ padding: 12 }}>
      <RigorousControls suite="cube-cs-deep" />
      <div>
        Host (3600s) Seq: <span id="cube-cs-deep-host-seq">{s.cubeCsDeepHostSeq}</span>
      </div>
      <CsDeepOuterSlot />
      <CsDeepTtlOuterSlot />
    </div>
  );
}
