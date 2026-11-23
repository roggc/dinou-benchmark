import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function CubeHsSdpDynBailoutInner() {
  const c = await cookies();
  const h = await headers();
  void h.get("user-agent");
  const user = c.get("sdp_user")?.value || "sdp-guest";
  const s = getRigorousState();
  return (
    <div id="cube-hssdp-dyn-bailout-page">
      <h3>SDP Dynamic Implicit Bailout Page (cookie/header)</h3>
      <p>
        Dyn Bailout Seq: <span id="cube-hssdp-dyn-bailout-seq">{s.cubeHsSdpDynBailoutSeq}</span> |
        User: <span id="cube-hssdp-dyn-bailout-user">{user}</span>
      </p>
    </div>
  );
}

export default function CubeHsSdpDynBailoutPage() {
  return (
    <Suspense fallback={null}>
      <CubeHsSdpDynBailoutInner />
    </Suspense>
  );
}
