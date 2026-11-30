import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeMisNotFoundTtlState } from "../../../../next-cached-segments";

export function generateStaticParams() {
  return [{ slug: "flash-sale" }];
}

async function MisNotFoundTtlHole() {
  await connection();
  await sleep(10);
  const s = getRigorousState();
  return (
    <div id="cube-mis-nf-ttl-hole">
      MIS NotFound TTL Hole tag=ttl | seq=
      <span id="cube-mis-nf-ttl-hole-seq">{s.cubeMisNotFoundTtlSeq}</span>
    </div>
  );
}

async function MisNotFoundTtlBody({ slug }: { slug: string }) {
  const s = await getCubeMisNotFoundTtlState(slug);
  if (s.cubeMisTriggerNotFoundTtl) {
    notFound();
  }
  return (
    <div id="cube-mis-nf-ttl-ok" style={{ border: "1px solid #0d9488", padding: 10 }}>
      <h3>Mid-ISR To-NotFound TTL=1s ({slug})</h3>
      <div>
        MIS NotFound TTL Shell (1s) Seq:{" "}
        <span id="cube-mis-nf-ttl-seq">{s.cubeMisNotFoundTtlSeq}</span>
      </div>
      <Suspense fallback={<div>Loading NF TTL hole...</div>}>
        <MisNotFoundTtlHole />
      </Suspense>
    </div>
  );
}

export default async function CubeMidIsrToNotFoundTtlPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (slug !== "flash-sale") {
    notFound();
  }
  return (
    <Suspense fallback={<div>Loading NF TTL page...</div>}>
      <MisNotFoundTtlBody slug={slug} />
    </Suspense>
  );
}
