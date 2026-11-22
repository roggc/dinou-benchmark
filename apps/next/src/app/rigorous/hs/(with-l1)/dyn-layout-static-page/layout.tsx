import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";

async function HsAsymDynLayoutInner({ children }: { children: ReactNode }) {
  await connection();
  const s = getRigorousState();
  return (
    <div id="hs-asym-dyn-layout" style={{ border: "1px dashed #ef6c00", padding: 8, marginTop: 8 }}>
      <div>
        Asymmetric Dynamic Layout (revalidate=0) Seq:{" "}
        <span id="hs-asym-dyn-layout-seq">{s.hsAsymDynLayoutSeq}</span>
        <RigorousClientProbe id="hs-asym-dyn-layout-client" label="Asym Dyn Layout Client" />
      </div>
      {children}
    </div>
  );
}

export default function HsAsymDynLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <HsAsymDynLayoutInner>{children}</HsAsymDynLayoutInner>
    </Suspense>
  );
}
