"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

export function Z97SoakClient({ nextId }: { nextId: string }) {
  const router = useRouter();
  return (
    <div id="z97-soak-controls" style={{ marginTop: 8, display: "flex", gap: 8 }}>
      <Link id="link-z97-next" href={`/rigorous/z/soak/${nextId}`} prefetch={false}>
        Next Soak
      </Link>
      <Link id="link-z97-first" href="/rigorous/z/soak/1" prefetch={false}>
        Back To Soak 1
      </Link>
      <button
        id="btn-z97-refresh-slot"
        type="button"
        onClick={() => router.refresh()}
      >
        Refresh Slot
      </button>
    </div>
  );
}
