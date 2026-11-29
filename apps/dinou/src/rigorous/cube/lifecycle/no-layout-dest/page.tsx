import { Link } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../rigorous-controls";

function LcNoLayoutSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-lc-nolayout-slot-box">
      LC No-Layout Slot Seq:{" "}
      <span id="cube-lc-nolayout-slot-seq">{s.cubeLcNoLayoutSlotSeq}</span>
    </div>
  );
}

export default function CubeLifecycleNoLayoutDestPage() {
  const s = getRigorousState();
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <title>LC No-Layout Destination</title>
        <link rel="stylesheet" href="/global.css" />
      </head>
      <body>
        <div id="cube-lc-nolayout-page" style={{ border: "2px solid #0277bd", padding: 12 }}>
          <RigorousControls suite="cube-lc-nolayout" />
          <div>
            LC No-Layout Host Seq:{" "}
            <span id="cube-lc-nolayout-host-seq">{s.cubeLcNoLayoutHostSeq}</span>
          </div>
          <DinouCacheSlot
            id="cube-lc-nolayout-slot"
            tags={["cube-lc-nolayout-slot-tag"]}
            revalidate={3600}
          >
            <LcNoLayoutSlotContent />
          </DinouCacheSlot>
          <Link id="nav-lc-nolayout-back" href="/rigorous/cube/lifecycle">
            Back to LC Main
          </Link>
        </div>
      </body>
    </html>
  );
}
