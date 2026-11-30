import { Suspense } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getCubeEncSeq, getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function EncSlotInner({ category, slug }: { category: string; slug: string }) {
  const s = getRigorousState();
  const seq = getCubeEncSeq(s, category, "Slot");
  return (
    <div id="cube-enc-slot-box">
      Enc Slot (<span id="cube-enc-slot-param">{`${category}/${slug}`}</span>) Seq:{" "}
      <span id="cube-enc-slot-seq">{seq}</span>
    </div>
  );
}

async function EncPprHole({ category, slug }: { category: string; slug: string }) {
  const ctx = getContext();
  const q = typeof ctx?.req?.query?.q === "string" ? ctx.req.query.q : "ok";
  await sleep(10);
  const s = getRigorousState();
  return (
    <div id="cube-enc-hole">
      Enc PPR Hole ({q}) cat=<span id="cube-enc-hole-cat">{category}</span> | slug=
      <span id="cube-enc-hole-slug">{slug}</span> | Seq:{" "}
      <span id="cube-enc-hole-seq">{s.cubeEncHoleSeq}</span>
    </div>
  );
}

export default function CubeEncodedSlugPage({
  params,
}: {
  params: { category: string; slug: string };
}) {
  const s = getRigorousState();
  const pageSeq = getCubeEncSeq(s, params.category, "Page");
  return (
    <div id="cube-enc-page" style={{ border: "1px solid #16a34a", padding: 10 }}>
      <div>
        Enc Page cat=<span id="cube-enc-page-cat">{params.category}</span> | slug=
        <span id="cube-enc-page-slug">{params.slug}</span> | Seq:{" "}
        <span id="cube-enc-page-seq">{pageSeq}</span>
      </div>
      <DinouCacheSlot
        id={`enc-slot-${params.category}-${params.slug}`}
        tags={[`enc-slot-tag-${params.slug}`]}
        revalidate={3600}
      >
        <EncSlotInner category={params.category} slug={params.slug} />
      </DinouCacheSlot>
      <Suspense fallback={<div id="cube-enc-hole-fallback">Loading encoded hole...</div>}>
        <EncPprHole category={params.category} slug={params.slug} />
      </Suspense>
    </div>
  );
}
