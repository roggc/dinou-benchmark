import { Suspense } from "react";
import { getContext, Link, type DinouLinkTarget } from "dinou";
import { sleep } from "@/shared/lib/data";

async function Z95AsyncAnchor() {
  const ctx = getContext();
  void ctx?.req?.query;
  await sleep(350);
  return (
    <div id="z95-anchor-bottom" style={{ padding: 24, border: "2px solid #22c55e" }}>
      Z95 Async Anchor Bottom
      <div>
        <Link id="link-z95-samepage-hash" href={"#z95-anchor-top" as DinouLinkTarget}>
          Same-page #top
        </Link>
      </div>
    </div>
  );
}

export default function Z95TallBPage() {
  return (
    <div id="z95-tall-b" style={{ minHeight: "2600px", padding: 16 }}>
      <h1 id="z95-anchor-top">Z95 Tall B</h1>
      <div style={{ height: "2100px" }}>Tall B Spacer</div>
      <Suspense fallback={<div id="z95-anchor-loading">Loading async anchor...</div>}>
        <Z95AsyncAnchor />
      </Suspense>
    </div>
  );
}
