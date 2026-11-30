import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeGuardsItemPage({
  params,
  itemLabel,
}: {
  params?: { id?: string };
  itemLabel?: string;
}) {
  const s = getRigorousState();
  return (
    <div id="cube-guards-item-page" style={{ marginTop: 6 }}>
      Item: <span id="cube-guards-item-id">{params?.id ?? "unknown"}</span> | Label:{" "}
      <span id="cube-guards-item-label">{itemLabel ?? `item:${params?.id ?? "unknown"}`}</span> |
      Shell Seq: <span id="cube-guards-item-shell-seq">{s.cubeGuardsItemShellSeq}</span>
    </div>
  );
}
