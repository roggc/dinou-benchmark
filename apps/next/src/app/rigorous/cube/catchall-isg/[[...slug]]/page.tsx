import { Suspense } from "react";
import { connection } from "next/server";
import { getCubeCatchallSeq, getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeCaPageShellState } from "../../../next-cached-segments";
import { QueryParamSpan } from "../../query-param-span";

export function generateStaticParams() {
  // Only pre-render a neutral warmup param so root, docs, and docs/v2 remain 100% on-demand ISG
  return [{ slug: ["warmup"] }];
}

async function CatchallPageHole({ slugKey }: { slugKey: string }) {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-ca-page-hole">
      Catchall Page Hole ({slugKey}) Seq:{" "}
      <span id="cube-ca-page-hole-seq">{getCubeCatchallSeq(s, slugKey, "PageHole")}</span> | v:{" "}
      <QueryParamSpan id="cube-ca-page-hole-v" name="v" fallback="0" />
    </div>
  );
}

export default async function CubeCatchallSlugPage({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  const slugKey = Array.isArray(slug) && slug.length > 0 ? slug.join("/") : "root";
  const s = await getCubeCaPageShellState(slugKey);
  return (
    <div id="cube-ca-page" style={{ marginTop: 8 }}>
      <div>
        Catchall Page (<span id="cube-ca-page-slug">{slugKey}</span>) Shell Seq:{" "}
        <span id="cube-ca-page-shell-seq">{getCubeCatchallSeq(s, slugKey, "PageShell")}</span>
      </div>
      <Suspense fallback={<div>Loading catchall page hole...</div>}>
        <CatchallPageHole slugKey={slugKey} />
      </Suspense>
    </div>
  );
}
