import type { ReactNode } from "react";
import { notFound } from "next/navigation";

export default async function CubeGuardsItemLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[a-z0-9-]+$/.test(id) || id === "forbidden") {
    notFound();
  }
  return (
    <div id="cube-guards-item-l2" style={{ border: "1px solid #2e7d32", padding: 8, marginTop: 8 }}>
      <div>
        Guards Item L2: <span id="cube-guards-item-l2-id">{id}</span>
      </div>
      {children}
    </div>
  );
}
