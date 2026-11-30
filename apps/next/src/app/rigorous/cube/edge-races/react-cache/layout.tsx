import { Suspense, type ReactNode } from "react";
import { headers } from "next/headers";
import { getErCachedViewer } from "../shared-rc-cache";

async function ErRcL2Inner() {
  const h = await headers();
  const tenant = h.get("x-er-tenant") || "default";
  const viewer = await getErCachedViewer(tenant);
  return (
    <>
      tenant=<span id="cube-er-rc-l2-tenant">{viewer.tenant}</span> | callId=
      <span id="cube-er-rc-l2-call">{viewer.callId}</span>
    </>
  );
}

export default function CubeErReactCacheLayout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-er-rc-l2" style={{ border: "1px dashed #7c3aed", padding: 10 }}>
      <div>
        ER React.cache Dynamic L2{" "}
        <Suspense fallback={<span>...</span>}>
          <ErRcL2Inner />
        </Suspense>
      </div>
      <div style={{ marginTop: 8 }}>{children}</div>
    </div>
  );
}
