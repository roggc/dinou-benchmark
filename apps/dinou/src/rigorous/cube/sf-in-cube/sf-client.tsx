"use client";

import { useActionState, useState } from "react";

export function SfSlotActionsClient({
  slotId,
  slotSeq,
  importedAction,
  boundAction,
}: {
  slotId: "l1" | "page";
  slotSeq: number;
  importedAction: (tag: string) => Promise<{ ok: true; result: string }>;
  boundAction: (arg: string) => Promise<{ ok: true; result: string }>;
}) {
  const [importedOut, setImportedOut] = useState("idle");
  const [boundOut, setBoundOut] = useState("idle");

  return (
    <div id={`cube-sf-${slotId}-slot-box`} style={{ marginTop: 6 }}>
      <div>
        SF {slotId.toUpperCase()} Slot Seq:{" "}
        <span id={`cube-sf-${slotId}-slot-seq`}>{slotSeq}</span>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
        <button
          type="button"
          id={`btn-sf-${slotId}-imported`}
          onClick={async () => {
            const res = await importedAction(slotId);
            setImportedOut(res.result);
          }}
        >
          Call Imported SF ({slotId})
        </button>
        <span id={`sf-${slotId}-imported-out`}>{importedOut}</span>

        <button
          type="button"
          id={`btn-sf-${slotId}-bound`}
          onClick={async () => {
            const res = await boundAction("client-arg");
            setBoundOut(res.result);
          }}
        >
          Call Bound SF ({slotId})
        </button>
        <span id={`sf-${slotId}-bound-out`}>{boundOut}</span>
      </div>
    </div>
  );
}

export function SfShellFormClient({
  action,
}: {
  action: (
    prevState: { status: string; seq: number },
    formData: FormData
  ) => Promise<{ status: string; seq: number }>;
}) {
  const [state, formAction, isPending] = useActionState(action, {
    status: "idle",
    seq: 100,
  });

  return (
    <form action={formAction} id="sf-shell-form" style={{ marginTop: 8 }}>
      <input type="hidden" name="note" value="from-shell-form" />
      <input type="hidden" name="targetSeq" value="781" />
      <button type="submit" id="btn-sf-form-submit" disabled={isPending}>
        Submit Shell Form
      </button>{" "}
      Status: <span id="sf-form-status">{state.status}</span> | Seq:{" "}
      <span id="sf-form-seq">{state.seq}</span>
    </form>
  );
}
