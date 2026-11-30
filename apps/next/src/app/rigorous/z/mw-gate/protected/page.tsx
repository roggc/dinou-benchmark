import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { Z103ProtectedControls } from "../mw-gate-client";

async function Z103ProtectedBody() {
  await connection();
  const s = getRigorousState();
  return (
    <>
      <div id="z103-protected-secret">Z103_PROTECTED_SECRET_CANARY_7741</div>
      <div>
        Server Count: <span id="z103-protected-count">{s.z103ProtectedCount}</span>
      </div>
      <Z103ProtectedControls initialCount={s.z103ProtectedCount} />
    </>
  );
}

export default function Z103ProtectedPage() {
  return (
    <section id="z103-protected-view" style={{ padding: 12 }}>
      <h2>Z103 Protected Vault</h2>
      <Suspense fallback={<div>Loading vault...</div>}>
        <Z103ProtectedBody />
      </Suspense>
    </section>
  );
}
