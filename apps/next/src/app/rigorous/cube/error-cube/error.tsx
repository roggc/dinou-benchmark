"use client";

import { startTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function CubeErrorBoundary({
  error,
  reset,
}: {
  error?: Error & { digest?: string };
  reset?: () => void;
}) {
  const router = useRouter();
  return (
    <div id="cube-err-boundary" style={{ border: "2px solid #c62828", padding: 10, marginTop: 8 }}>
      <div>
        <strong>Cube Error Boundary:</strong>{" "}
        <span id="cube-err-msg">{error?.message ?? "Unknown error"}</span>
      </div>
      <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
        <button
          type="button"
          id="btn-err-reset"
          onClick={() => {
            startTransition(() => {
              router.refresh();
              reset?.();
            });
          }}
        >
          Reset Error Boundary
        </button>
        <Link id="link-err-recover" href="/rigorous/cube/error-cube/healthy">
          Recover Healthy
        </Link>
      </div>
    </div>
  );
}
