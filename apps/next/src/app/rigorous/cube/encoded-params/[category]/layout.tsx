import type { ReactNode } from "react";
import { getCubeEncSeq } from "@/shared/lib/rigorous-state";
import { getCubeEncCategoryState } from "../../../next-cached-segments";

export default async function CubeEncodedCategoryLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;
  const s = await getCubeEncCategoryState(category);
  const catSeq = getCubeEncSeq(s, category, "Cat");
  return (
    <div id="cube-enc-cat-layout" style={{ border: "1px solid #0284c7", padding: 10 }}>
      <div>
        Enc Category L2 param=<span id="cube-enc-cat-param">{category}</span> | Seq:{" "}
        <span id="cube-enc-cat-seq">{catSeq}</span>
      </div>
      <div id="cube-enc-cat-outlet" style={{ marginTop: 8 }}>
        {children}
      </div>
    </div>
  );
}
