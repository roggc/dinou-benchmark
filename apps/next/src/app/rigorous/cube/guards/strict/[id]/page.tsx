import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { sleep } from "@/shared/lib/data";
import { getCubeGuardsStrictShellState } from "../../../../next-cached-segments";

export function generateStaticParams() {
  return [{ id: "known" }];
}

async function StrictHole() {
  await connection();
  await sleep(15);
  return <span id="cube-guards-strict-hole">live-ok</span>;
}

export default async function CubeGuardsStrictPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (id !== "known") {
    notFound();
  }
  const s = await getCubeGuardsStrictShellState(id);
  return (
    <div id="cube-guards-strict-page" style={{ marginTop: 8 }}>
      Strict ID: <span id="cube-guards-strict-id">{id}</span> | Shell Seq:{" "}
      <span id="cube-guards-strict-shell-seq">{s.cubeGuardsStrictShellSeq}</span> | Hole:{" "}
      <Suspense fallback={<span>loading...</span>}>
        <StrictHole />
      </Suspense>
    </div>
  );
}
