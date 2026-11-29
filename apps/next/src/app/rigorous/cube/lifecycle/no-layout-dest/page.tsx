import Link from "next/link";
import { RigorousControls } from "../../../rigorous-controls";
import { getCubeLcNoLayoutHostState, getCubeLcNoLayoutSlotState } from "../../../next-cached-segments";

async function LcNoLayoutSlotContent() {
  const s = await getCubeLcNoLayoutSlotState();
  return (
    <div id="cube-lc-nolayout-slot-box">
      LC No-Layout Slot Seq:{" "}
      <span id="cube-lc-nolayout-slot-seq">{s.cubeLcNoLayoutSlotSeq}</span>
    </div>
  );
}

export default async function CubeLifecycleNoLayoutDestPage() {
  const s = await getCubeLcNoLayoutHostState();
  return (
    <div id="cube-lc-nolayout-page" style={{ border: "2px solid #0277bd", padding: 12 }}>
      <RigorousControls suite="cube-lc-nolayout" />
      <div>
        LC No-Layout Host Seq:{" "}
        <span id="cube-lc-nolayout-host-seq">{s.cubeLcNoLayoutHostSeq}</span>
      </div>
      <LcNoLayoutSlotContent />
      <Link id="nav-lc-nolayout-back" href="/rigorous/cube/lifecycle">
        Back to LC Main
      </Link>
    </div>
  );
}
