import type { ReactNode } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeHsImpCookieL2Layout({ children }: { children: ReactNode }) {
  const ctx = getContext();
  const rawUser = ctx?.req?.cookies?.hs_imp_user;
  const user = typeof rawUser === "string" && rawUser ? rawUser : "imp-guest";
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
