import type { ReactNode } from "react";
import { getCubeEncSeq, getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeEncodedCategoryLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: { category: string };
}) {
  const s = getRigorousState();
  const catSeq = getCubeEncSeq(s, params.category, "Cat");
  return (
    <div id="cube-enc-cat-layout" style={{ border: "1px solid #0284c7", padding: 10 }}>
      <div>
        Enc Category L2 param=<span id="cube-enc-cat-param">{params.category}</span> | Seq:{" "}
        <span id="cube-enc-cat-seq">{catSeq}</span>
      </div>
      <div id="cube-enc-cat-outlet" style={{ marginTop: 8 }}>
        {children}
      </div>
    </div>
  );
}
