import { redirect } from "next/navigation";
import { getCubeGuardsItemShellState } from "../../../../next-cached-segments";

export function generateStaticParams() {
  return [{ id: "allowed-1" }];
}

export default async function CubeGuardsItemPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (id === "bounce") {
    redirect("/rigorous/cube/guards/landed");
  }
  const s = await getCubeGuardsItemShellState(id);
  return (
    <div id="cube-guards-item-page" style={{ marginTop: 6 }}>
      Item: <span id="cube-guards-item-id">{id}</span> | Label:{" "}
      <span id="cube-guards-item-label">{`item:${id}`}</span> | Shell Seq:{" "}
      <span id="cube-guards-item-shell-seq">{s.cubeGuardsItemShellSeq}</span>
    </div>
  );
}
