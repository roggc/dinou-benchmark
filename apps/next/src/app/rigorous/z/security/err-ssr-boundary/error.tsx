"use client";

export default function Z91ErrSsrBoundaryError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  return (
    <div id="z91-err-boundary-fallback">
      <span id="z91-err-boundary-msg">{error?.message || "redacted"}</span>
    </div>
  );
}
