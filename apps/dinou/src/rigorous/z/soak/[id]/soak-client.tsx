"use client";

import { Link, refreshSlot, type DinouLinkTarget } from "dinou";

export function Z97SoakClient({ id, nextId }: { id: string; nextId: string }) {
  return (
    <div id="z97-soak-controls" style={{ marginTop: 8, display: "flex", gap: 8 }}>
      <Link id="link-z97-next" href={`/rigorous/z/soak/${nextId}` as DinouLinkTarget} prefetch={false}>
        Next Soak
      </Link>
      <Link id="link-z97-first" href={"/rigorous/z/soak/1" as DinouLinkTarget} prefetch={false}>
        Back To Soak 1
      </Link>
      <button
        id="btn-z97-refresh-slot"
        type="button"
        onClick={() => refreshSlot(`z97-soak-slot-${id}`, { fresh: true })}
      >
        Refresh Slot
      </button>
    </div>
  );
}
