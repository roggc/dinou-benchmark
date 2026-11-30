import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { Z105SsrClient } from "../csp-client";

async function Z105SsrStreamHole() {
  const ctx = getContext() as any;
  const hasServerNonce = Boolean(ctx?.cspNonce && String(ctx.cspNonce).length >= 8);
  await sleep(60);
  const s = getRigorousState();
  return (
    <div id="z105-ssr-hole-resolved">
      <div id="z105-ssr-hole-seq">{s.z105HoleSeq}</div>
      <div id="z105-ssr-nonce-present">{hasServerNonce ? "yes" : "no"}</div>
    </div>
  );
}

export default function Z105CspSsrPage() {
  return (
    <section id="z105-ssr-page" style={{ padding: 12 }}>
      <h2>Z105 Strict CSP Nonce (Dynamic SSR)</h2>
      <Z105SsrClient />
      <Suspense fallback={<div id="z105-ssr-fb">Loading SSR CSP hole...</div>}>
        <Z105SsrStreamHole />
      </Suspense>
    </section>
  );
}
