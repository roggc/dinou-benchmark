import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeSfDonePage() {
  const s = getRigorousState();
  return (
    <div id="cube-sf-done" style={{ marginTop: 8 }}>
      SF Redirect Done! Mutation:{" "}
      <span id="cube-sf-done-mutation">{s.cubeSfLastMutation}</span> | Calls:{" "}
      <span id="cube-sf-done-count">{s.cubeSfCallCount}</span>
    </div>
  );
}
