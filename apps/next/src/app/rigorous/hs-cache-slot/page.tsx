import { Suspense, type ReactNode } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousClientProbe, RigorousSlotWidget } from "@/shared/components/rigorous-ui";
import { rigorousSlotServerPing } from "../rigorous-actions";
import { getHscsPageAHostState, getHscsPageAOuterSlotState } from "../next-cached-segments";

async function HscsPageASlotContent() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 3600 });
  cacheTag("hscs-tag-page-a-slot", "slot:hscs-page-a-slot", "slot:*");
  const s = getRigorousState();
  const seq = s.hscsPageASlotSeq;
  const label = s.hscsPageASlotLabel;
  if (s.hscsPageASlotDelayMs > 0) {
    await sleep(s.hscsPageASlotDelayMs);
  }
  return (
    <div id="hscs-page-a-slot-box" style={{ border: "1px solid #2e7d32", padding: 6 }}>
      <div>
        Page A Slot Seq: <span id="hscs-page-a-slot-seq">{seq}</span> | Label:{" "}
        <span id="hscs-page-a-slot-label">{label}</span>
      </div>
      <RigorousSlotWidget
        id="hscs-page-a-slot-widget"
        serverToken={`page-a-slot-${seq}`}
        onServerPing={rigorousSlotServerPing}
      />
    </div>
  );
}

async function HscsPageASharedSlotContent() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 3600 });
  cacheTag("hscs-tag-shared", "slot:hscs-page-a-shared-slot", "slot:*");
  const s = getRigorousState();
  return (
    <div id="hscs-page-a-shared-box">
      Page A Shared Seq: <span id="hscs-page-a-shared-seq">{s.hscsPageASharedSeq}</span>
    </div>
  );
}

async function HscsPageAInnerSlotContent() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 3600 });
  cacheTag("hscs-tag-page-a-inner", "slot:hscs-page-a-inner-slot", "slot:*");
  const s = getRigorousState();
  return (
    <div id="hscs-page-a-inner-box" style={{ border: "1px dotted #1565c0", padding: 4, marginTop: 4 }}>
      Page A Inner Seq: <span id="hscs-page-a-inner-seq">{s.hscsPageAInnerSeq}</span>
    </div>
  );
}

async function HscsPageAOuterSlotContent({ children }: { children: ReactNode }) {
  const s = await getHscsPageAOuterSlotState();
  return (
    <div id="hscs-page-a-outer-box" style={{ border: "1px dashed #1565c0", padding: 6 }}>
      <div>
        Page A Outer Seq: <span id="hscs-page-a-outer-seq">{s.hscsPageAOuterSeq}</span>
      </div>
      {children}
    </div>
  );
}

async function HscsPageADynSlotContent() {
  await connection();
  const s = getRigorousState();
  return (
    <div id="hscs-page-a-dyn-box">
      Page A Dyn (revalidate=0) Seq: <span id="hscs-page-a-dyn-seq">{s.hscsPageADynSeq}</span>
    </div>
  );
}

async function HscsPageATtlSlotContent() {
  "use cache";
  cacheLife({ stale: 0, revalidate: 1, expire: 1 });
  cacheTag("hscs-tag-page-a-ttl", "slot:hscs-page-a-ttl-slot", "slot:*");
  const s = getRigorousState();
  return (
    <div id="hscs-page-a-ttl-box">
      Page A TTL (1s) Seq: <span id="hscs-page-a-ttl-seq">{s.hscsPageATtlSeq}</span>
    </div>
  );
}

export default async function HsCacheSlotPageA() {
  const s = await getHscsPageAHostState();
  return (
    <div id="hscs-page-a">
      <h2>HS + Cache-Slot Page A (Non-PPR)</h2>
      <p>
        Page A Host Seq: <span id="hscs-page-a-host-seq">{s.hscsPageAHostSeq}</span>
      </p>
      <RigorousClientProbe id="hscs-page-a-client" label="Page A Client" />

      <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
        <HscsPageASlotContent />
        <HscsPageASharedSlotContent />
        <HscsPageAOuterSlotContent>
          <HscsPageAInnerSlotContent />
        </HscsPageAOuterSlotContent>
        <Suspense fallback={null}>
          <HscsPageADynSlotContent />
        </Suspense>
        <Suspense fallback={null}>
          <HscsPageATtlSlotContent />
        </Suspense>
      </div>
    </div>
  );
}
