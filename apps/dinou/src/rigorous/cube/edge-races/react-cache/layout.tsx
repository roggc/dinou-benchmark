import type { ReactNode } from "react";
import { getContext } from "dinou";
import { getErCachedViewer } from "../shared-rc-cache";

export default async function CubeErReactCacheLayout({ children }: { children: ReactNode }) {
  const ctx = getContext();
  const qTenant = typeof ctx?.req?.query?.tenant === "string" ? ctx.req.query.tenant : "";
  const hTenant = typeof ctx?.req?.headers?.["x-er-tenant"] === "string" ? ctx.req.headers["x-er-tenant"] : "";
  const tenant = qTenant || hTenant || "default";
  const viewer = await getErCachedViewer(tenant);
  return (
    <div id="cube-er-rc-l2" style={{ border: "1px dashed #7c3aed", padding: 10 }}>
      <div>
        ER React.cache Dynamic L2 tenant=
        <span id="cube-er-rc-l2-tenant">{viewer.tenant}</span> | callId=
        <span id="cube-er-rc-l2-call">{viewer.callId}</span>
      </div>
      <div style={{ marginTop: 8 }}>{children}</div>
    </div>
  );
}
