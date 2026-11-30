import { Suspense, type ReactNode } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getCubeCatchallSeq, getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function CatchallL2SlotContent({ slugKey }: { slugKey: string }) {
  const s = getRigorousState();
  return (
    <div id="cube-ca-l2-slot-box">
      Catchall L2 Slot ({slugKey}) Seq:{" "}
      <span id="cube-ca-l2-slot-seq">{getCubeCatchallSeq(s, slugKey, "L2Slot")}</span>
    </div>
  );
}

async function CatchallL2Hole({ slugKey }: { slugKey: string }) {
  const ctx = getContext();
  const rawV = ctx?.req?.query?.v;
  const v = typeof rawV === "string" && rawV ? rawV : "0";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-ca-l2-hole">
      Catchall L2 Hole ({slugKey}) Seq:{" "}
      <span id="cube-ca-l2-hole-seq">{getCubeCatchallSeq(s, slugKey, "L2Hole")}</span> | v:{" "}
      <span id="cube-ca-l2-hole-v">{v}</span>
    </div>
  );
}

export default function CubeCatchallSlugLayout({
  children,
  params,
}: {
  children: ReactNode;
  params?: { slug?: string[] };
}) {
  const slugKey =
    Array.isArray(params?.slug) && params.slug.length > 0 ? params.slug.join("/") : "root";
  const slugId = slugKey.replace(/\//g, "-");
  const s = getRigorousState();
  return (
    <div id="cube-ca-l2" style={{ border: "1px solid #2e7d32", padding: 10, marginTop: 8 }}>
      <div>
        Catchall L2 (<span id="cube-ca-slug-key">{slugKey}</span>) Shell Seq:{" "}
        <span id="cube-ca-l2-shell-seq">{getCubeCatchallSeq(s, slugKey, "L2Shell")}</span>
      </div>
      <DinouCacheSlot
        id={`cube-ca-l2-slot-${slugId}`}
        tags={[`cube-ca-l2-slot-tag-${slugId}`]}
        revalidate={3600}
      >
        <CatchallL2SlotContent slugKey={slugKey} />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading catchall L2 hole...</div>}>
        <CatchallL2Hole slugKey={slugKey} />
      </Suspense>
      <div id="cube-ca-l2-outlet">{children}</div>
    </div>
  );
}
