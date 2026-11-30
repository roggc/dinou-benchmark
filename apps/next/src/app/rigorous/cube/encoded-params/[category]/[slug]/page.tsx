import { Suspense } from "react";
import { connection } from "next/server";
import { getCubeEncSeq, getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import {
  getCubeEncPageState,
  getCubeEncSlotState,
} from "../../../../next-cached-segments";

export function generateStaticParams() {
  return [
    { category: "café", slug: "crème brûlée" },
    { category: "hello world", slug: "c++ guide" },
  ];
}

async function EncSlotInner({ category, slug }: { category: string; slug: string }) {
  const s = await getCubeEncSlotState(category, slug);
  const seq = getCubeEncSeq(s, category, "Slot");
  return (
    <div id="cube-enc-slot-box">
      Enc Slot (<span id="cube-enc-slot-param">{`${category}/${slug}`}</span>) Seq:{" "}
      <span id="cube-enc-slot-seq">{seq}</span>
    </div>
  );
}

async function EncPprHole({ category, slug }: { category: string; slug: string }) {
  await connection();
  await sleep(10);
  const s = getRigorousState();
  return (
    <div id="cube-enc-hole">
      Enc PPR Hole (ok) cat=<span id="cube-enc-hole-cat">{category}</span> | slug=
      <span id="cube-enc-hole-slug">{slug}</span> | Seq:{" "}
      <span id="cube-enc-hole-seq">{s.cubeEncHoleSeq}</span>
    </div>
  );
}

export default async function CubeEncodedSlugPage({
  params,
}: {
  params: Promise<{ category: string; slug: string }>;
}) {
  const { category, slug } = await params;
  const s = await getCubeEncPageState(category, slug);
  const pageSeq = getCubeEncSeq(s, category, "Page");
  return (
    <div id="cube-enc-page" style={{ border: "1px solid #16a34a", padding: 10 }}>
      <div>
        Enc Page cat=<span id="cube-enc-page-cat">{category}</span> | slug=
        <span id="cube-enc-page-slug">{slug}</span> | Seq:{" "}
        <span id="cube-enc-page-seq">{pageSeq}</span>
      </div>
      <EncSlotInner category={category} slug={slug} />
      <Suspense fallback={<div id="cube-enc-hole-fallback">Loading encoded hole...</div>}>
        <EncPprHole category={category} slug={slug} />
      </Suspense>
    </div>
  );
}
