import { Suspense } from "react";
import { getContext } from "dinou";
import { getCubeCatchallSeq, getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function CatchallPageHole({ slugKey }: { slugKey: string }) {
  const ctx = getContext();
  const rawV = ctx?.req?.query?.v;
  const v = typeof rawV === "string" && rawV ? rawV : "0";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-ca-page-hole">
      Catchall Page Hole ({slugKey}) Seq:{" "}
      <span id="cube-ca-page-hole-seq">{getCubeCatchallSeq(s, slugKey, "PageHole")}</span> | v:{" "}
      <span id="cube-ca-page-hole-v">{v}</span>
    </div>
  );
}

export default function CubeCatchallSlugPage({ params }: { params?: { slug?: string[] } }) {
  const slugKey =
    Array.isArray(params?.slug) && params.slug.length > 0 ? params.slug.join("/") : "root";
  const s = getRigorousState();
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
