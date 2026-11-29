import type { ReactNode } from "react";
import { Link } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../rigorous-controls";

export default function CubeLifecycleResetDestLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <title>LC Reset-Layout Destination</title>
        <link rel="stylesheet" href="/global.css" />
      </head>
      <body>
        <div id="cube-lc-reset-layout" style={{ border: "2px solid #c62828", padding: 12 }}>
          <RigorousControls suite="cube-lc-reset" />
          <div>
            LC Reset Layout Seq:{" "}
            <span id="cube-lc-reset-layout-seq">{s.cubeLcResetLayoutSeq}</span>
          </div>
          <Link id="nav-lc-reset-back" href="/rigorous/cube/lifecycle">
            Back to LC Main
          </Link>
          <div id="cube-lc-reset-outlet">{children}</div>
        </div>
      </body>
    </html>
  );
}
