import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function CubeHsImpCookieL2Inner({ children }: { children: ReactNode }) {
  const c = await cookies();
  const user = c.get("hs_imp_user")?.value || "imp-guest";
  const s = getRigorousState();
  return (
    <div id="cube-hsimp-l2" style={{ border: "1px dashed #6a1b9a", padding: 10, marginTop: 8 }}>
      <div>
        <strong>HS-Implicit Cookie L2 (Implicit Dynamic) Seq:</strong>{" "}
        <span id="cube-hsimp-l2-seq">{s.cubeHsImpL2Seq}</span> | User:{" "}
        <span id="cube-hsimp-l2-user">{user}</span>
      </div>
      <div id="cube-hsimp-l2-outlet">{children}</div>
    </div>
  );
}

export default function CubeHsImpCookieL2Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <CubeHsImpCookieL2Inner>{children}</CubeHsImpCookieL2Inner>
    </Suspense>
  );
}
