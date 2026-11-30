import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { Z105CspClientPanel } from "./csp-client";

async function Z105DynamicHole() {
  const ctx = getContext() as any;
  const user = String(ctx?.req?.cookies?.z105_user || "anon");
  const hasServerNonce = Boolean(ctx?.cspNonce && String(ctx.cspNonce).length >= 8);
  await sleep(60);
  const s = getRigorousState();
  return (
    <div id="z105-hole-resolved">
      <div id="z105-hole-value">{`${user}:${s.z105HoleSeq}`}</div>
      <div id="z105-server-nonce-present">{hasServerNonce ? "yes" : "no"}</div>
    </div>
  );
}

export default function Z105CspPprPage() {
  const s = getRigorousState();
  return (
    <section id="z105-ppr-page" style={{ padding: 12 }}>
      <h2>Z105 Strict CSP Nonce (PPR)</h2>
      <div id="z105-shell-seq">{s.z105PprShellSeq}</div>
      <Z105CspClientPanel />
      <Suspense fallback={<div id="z105-hole-fb">Loading CSP hole...</div>}>
        <Z105DynamicHole />
      </Suspense>
    </section>
  );
}
