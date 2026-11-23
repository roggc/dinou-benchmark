import type { ReactNode } from "react";
import Link from "next/link";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeHsSdpL1State } from "../../next-cached-segments";

export default async function CubeHsSdpL1Layout({ children }: { children: ReactNode }) {
  const s = await getCubeHsSdpL1State();
  return (
    <div id="cube-hssdp-l1" style={{ border: "2px solid #00838f", padding: 12 }}>
      <RigorousControls suite="cube-hs-sdp" />
      <div>
        <strong>SDP L1 (Static 3600s) Seq:</strong>{" "}
        <span id="cube-hssdp-l1-seq">{s.cubeHsSdpL1Seq}</span>
        <RigorousClientProbe id="cube-hssdp-l1-client" label="SDP L1 Client" />
      </div>
      <nav style={{ display: "flex", gap: 10, margin: "8px 0" }}>
        <Link id="nav-sdp-static" href="/rigorous/cube/hs-static-dyn-page/l2">
          Static Page
        </Link>
        <Link id="nav-sdp-dyn-explicit" href="/rigorous/cube/hs-static-dyn-page/l2/dyn-explicit">
          Dyn Explicit (revalidate=0)
        </Link>
        <Link id="nav-sdp-dyn-bailout" href="/rigorous/cube/hs-static-dyn-page/l2/dyn-bailout">
          Dyn Bailout (cookie)
        </Link>
      </nav>
      <div id="cube-hssdp-l1-outlet">{children}</div>
    </div>
  );
}
