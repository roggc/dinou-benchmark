import { getRigorousState } from "@/shared/lib/rigorous-state";
import { Z103ProtectedControls } from "../mw-gate-client";

export default function Z103ProtectedPage() {
  const s = getRigorousState();
  return (
    <section id="z103-protected-view" style={{ padding: 12 }}>
      <h2>Z103 Protected Vault</h2>
      <div id="z103-protected-secret">Z103_PROTECTED_SECRET_CANARY_7741</div>
      <div>
        Server Count: <span id="z103-protected-count">{s.z103ProtectedCount}</span>
      </div>
      <Z103ProtectedControls initialCount={s.z103ProtectedCount} />
    </section>
  );
}
