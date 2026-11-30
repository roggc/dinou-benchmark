import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getZ105PprShellState } from "../../next-cached-segments";
import { Z105CspClientPanel } from "./csp-client";

async function Z105DynamicHole() {
  const c = await cookies();
  const h = await headers();
  const user = c.get("z105_user")?.value || "anon";
  const nonce = h.get("x-nonce") || "";
  const hasServerNonce = nonce.length >= 8;
  await sleep(60);
  const s = getRigorousState();
  return (
    <div id="z105-hole-resolved">
      <div id="z105-hole-value">{`${user}:${s.z105HoleSeq}`}</div>
      <div id="z105-server-nonce-present">{hasServerNonce ? "yes" : "no"}</div>
    </div>
  );
}

export default async function Z105CspPprPage() {
  const shell = await getZ105PprShellState();
  return (
    <section id="z105-ppr-page" style={{ padding: 12 }}>
      <h2>Z105 Strict CSP Nonce (PPR)</h2>
      <div id="z105-shell-seq">{shell.z105PprShellSeq}</div>
      <Z105CspClientPanel />
      <Suspense fallback={<div id="z105-hole-fb">Loading CSP hole...</div>}>
        <Z105DynamicHole />
      </Suspense>
    </section>
  );
}
