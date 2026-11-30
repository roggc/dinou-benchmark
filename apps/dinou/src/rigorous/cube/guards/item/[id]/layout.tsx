import type { ReactNode } from "react";

export default function CubeGuardsItemLayout({
  children,
  params,
}: {
  children: ReactNode;
  params?: { id?: string };
}) {
  return (
    <div id="cube-guards-item-l2" style={{ border: "1px solid #2e7d32", padding: 8, marginTop: 8 }}>
      <div>
        Guards Item L2: <span id="cube-guards-item-l2-id">{params?.id ?? "unknown"}</span>
      </div>
      {children}
    </div>
  );
}
