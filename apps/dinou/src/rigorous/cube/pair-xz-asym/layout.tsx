import { Suspense, type ReactNode } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousControls } from "../../rigorous-controls";

async function CubeXzL1Hole() {
  const ctx = getContext();
  const rawUser = ctx?.req?.cookies?.xz_user;
  const user = typeof rawUser === "string" && rawUser ? rawUser : "xz-guest";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-xz-l1-hole">
      XZ L1 Hole Seq: <span id="cube-xz-l1-hole-seq">{s.cubeXzL1HoleSeq}</span> | User:{" "}
      <span id="cube-xz-l1-hole-user">{user}</span>
    </div>
  );
}

export default function CubePairXzL1Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-xz-l1" style={{ border: "2px solid #6a1b9a", padding: 12 }}>
      <RigorousControls suite="cube-pair-xz" />
      <div>
        XZ L1 PPR Shell (3600s) Seq: <span id="cube-xz-l1-shell-seq">{s.cubeXzL1ShellSeq}</span>
      </div>
      <Suspense fallback={<div id="cube-xz-l1-fallback">Loading XZ L1 hole...</div>}>
        <CubeXzL1Hole />
      </Suspense>
      <div id="cube-xz-l1-outlet">{children}</div>
    </div>
  );
}
