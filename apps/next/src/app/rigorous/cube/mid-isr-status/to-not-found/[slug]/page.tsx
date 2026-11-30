import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeMisNotFoundState } from "../../../../next-cached-segments";

export function generateStaticParams() {
  return [{ slug: "promo-2026" }];
}

async function MisNotFoundHole() {
  await connection();
  await sleep(10);
  const s = getRigorousState();
  return (
    <div id="cube-mis-nf-hole">
      MIS NotFound PPR Hole tag=base | seq=
      <span id="cube-mis-nf-hole-seq">{s.cubeMisNotFoundSeq}</span>
    </div>
  );
}

export default async function CubeMidIsrToNotFoundPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (slug !== "promo-2026") {
    notFound();
  }
  const s = await getCubeMisNotFoundState(slug);
  if (s.cubeMisTriggerNotFound) {
    notFound();
  }
  return (
    <div id="cube-mis-nf-ok" style={{ border: "1px solid #16a34a", padding: 10 }}>
      <h3>Mid-ISR To-NotFound ({slug})</h3>
      <div>
        MIS NotFound Shell (3600s) Seq:{" "}
        <span id="cube-mis-nf-seq">{s.cubeMisNotFoundSeq}</span>
      </div>
      <Suspense fallback={<div id="cube-mis-nf-hole-fallback">Loading NF hole...</div>}>
        <MisNotFoundHole />
      </Suspense>
    </div>
  );
}
