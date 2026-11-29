import { Suspense } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeNfPageShellState } from "../../next-cached-segments";

type NfSearchParams = Promise<{ ok?: string; missing?: string; setCookie?: string }>;

async function NfHoleA({ searchParams }: { searchParams: NfSearchParams }) {
  const sp = await searchParams;
  const okVal = typeof sp?.ok === "string" && sp.ok ? sp.ok : "default-ok";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-nf-hole-a">
      NF Hole A OK: <span id="cube-nf-hole-a-ok">{okVal}</span> | Seq:{" "}
      <span id="cube-nf-hole-a-seq">{s.cubeNfHoleASeq}</span>
    </div>
  );
}

async function NfHoleB({ searchParams }: { searchParams: NfSearchParams }) {
  const sp = await searchParams;
  await sleep(15);
  if (sp?.setCookie === "1") {
    try {
      const cookieStore = await cookies();
      cookieStore.set("ppr_hole_ck", "from-ppr-hole", { path: "/" });
    } catch {
      // Next.js forbids mutating cookies inside Server Components / PPR holes
    }
  }
  if (sp?.missing === "1") {
    notFound();
  }
  const s = getRigorousState();
  return (
    <div id="cube-nf-hole-b">
      NF Hole B Healthy Seq: <span id="cube-nf-hole-b-seq">{s.cubeNfHoleBSeq}</span>
    </div>
  );
}

export default async function CubePprNotFoundPage({
  searchParams,
}: {
  searchParams: NfSearchParams;
}) {
  const s = await getCubeNfPageShellState();
  return (
    <div id="cube-nf-page">
      <div>
        NF Page PPR Shell (3600s) Seq:{" "}
        <span id="cube-nf-page-shell-seq">{s.cubeNfPageShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading NF Hole A...</div>}>
        <NfHoleA searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<div>Loading NF Hole B...</div>}>
        <NfHoleB searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
