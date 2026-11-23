import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeXzL1ShellState } from "../../next-cached-segments";

async function CubeXzL1Hole() {
  const cookieStore = await cookies();
  const rawUser = cookieStore.get("xz_user")?.value;
  const user = rawUser && rawUser.length > 0 ? rawUser : "xz-guest";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-xz-l1-hole">
      XZ L1 Hole Seq: <span id="cube-xz-l1-hole-seq">{s.cubeXzL1HoleSeq}</span> | User:{" "}
      <span id="cube-xz-l1-hole-user">{user}</span>
    </div>
  );
}

export default async function CubePairXzL1Layout({ children }: { children: ReactNode }) {
  const s = await getCubeXzL1ShellState();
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
