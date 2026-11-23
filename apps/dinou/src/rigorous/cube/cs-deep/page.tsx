import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";

function CsDeepInnerContent() {
  const s = getRigorousState();
  return (
    <div id="cube-cs-deep-inner" style={{ border: "1px dotted #1565c0", padding: 6, marginTop: 6 }}>
      Inner (3600s) Seq: <span id="cube-cs-deep-inner-seq">{s.cubeCsDeepInnerSeq}</span>
      <RigorousClientProbe id="cube-cs-deep-inner-client" label="CS Deep Inner Client" />
    </div>
  );
}

function CsDeepMiddleContent() {
  const s = getRigorousState();
  return (
    <div id="cube-cs-deep-middle" style={{ border: "1px dashed #2e7d32", padding: 8, marginTop: 6 }}>
      Middle (3600s) Seq: <span id="cube-cs-deep-middle-seq">{s.cubeCsDeepMiddleSeq}</span>
      <RigorousClientProbe id="cube-cs-deep-middle-client" label="CS Deep Middle Client" />
      <DinouCacheSlot id="cube-cs-deep-inner" tags={["cube-cs-deep-inner-tag"]} revalidate={3600}>
        <CsDeepInnerContent />
      </DinouCacheSlot>
    </div>
  );
}

function CsDeepOuterContent() {
  const s = getRigorousState();
  return (
    <div id="cube-cs-deep-outer" style={{ border: "2px solid #6a1b9a", padding: 10, marginTop: 8 }}>
      Outer (3600s) Seq: <span id="cube-cs-deep-outer-seq">{s.cubeCsDeepOuterSeq}</span>
      <RigorousClientProbe id="cube-cs-deep-outer-client" label="CS Deep Outer Client" />
      <DinouCacheSlot id="cube-cs-deep-middle" tags={["cube-cs-deep-middle-tag"]} revalidate={3600}>
        <CsDeepMiddleContent />
      </DinouCacheSlot>
    </div>
  );
}

function CsDeepTtlInnerFastContent() {
  const s = getRigorousState();
  return (
    <div id="cube-cs-deep-ttl-inner-fast">
      TTL Inner Fast (1s) Seq:{" "}
      <span id="cube-cs-deep-ttl-inner-fast-seq">{s.cubeCsDeepTtlInnerFastSeq}</span>
    </div>
  );
}

function CsDeepTtlMiddleContent() {
  const s = getRigorousState();
  return (
    <div id="cube-cs-deep-ttl-middle" style={{ border: "1px dashed #ef6c00", padding: 6, marginTop: 6 }}>
      TTL Middle (3600s) Seq:{" "}
      <span id="cube-cs-deep-ttl-middle-seq">{s.cubeCsDeepTtlMiddleSeq}</span>
      <DinouCacheSlot
        id="cube-cs-deep-ttl-inner-fast"
        tags={["cube-cs-deep-ttl-inner-fast-tag"]}
        revalidate={1}
      >
        <CsDeepTtlInnerFastContent />
      </DinouCacheSlot>
    </div>
  );
}

function CsDeepTtlOuterContent() {
  const s = getRigorousState();
  return (
    <div id="cube-cs-deep-ttl-outer" style={{ border: "1px solid #d84315", padding: 8, marginTop: 8 }}>
      TTL Outer (3600s) Seq:{" "}
      <span id="cube-cs-deep-ttl-outer-seq">{s.cubeCsDeepTtlOuterSeq}</span>
      <DinouCacheSlot
        id="cube-cs-deep-ttl-middle"
        tags={["cube-cs-deep-ttl-middle-tag"]}
        revalidate={3600}
      >
        <CsDeepTtlMiddleContent />
      </DinouCacheSlot>
    </div>
  );
}

export default function CubeCsDeepPage() {
  const s = getRigorousState();
  return (
    <div id="cube-cs-deep-page" style={{ padding: 12 }}>
      <RigorousControls suite="cube-cs-deep" />
      <div>
        Host (3600s) Seq: <span id="cube-cs-deep-host-seq">{s.cubeCsDeepHostSeq}</span>
      </div>
      <DinouCacheSlot id="cube-cs-deep-outer" tags={["cube-cs-deep-outer-tag"]} revalidate={3600}>
        <CsDeepOuterContent />
      </DinouCacheSlot>
      <DinouCacheSlot
        id="cube-cs-deep-ttl-outer"
        tags={["cube-cs-deep-ttl-outer-tag"]}
        revalidate={3600}
      >
        <CsDeepTtlOuterContent />
      </DinouCacheSlot>
    </div>
  );
}
