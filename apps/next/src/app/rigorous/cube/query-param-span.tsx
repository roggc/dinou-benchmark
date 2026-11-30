"use client";

import { useSearchParams } from "next/navigation";

export function QueryParamSpan({
  id,
  name,
  fallback = "0",
}: {
  id: string;
  name: string;
  fallback?: string;
}) {
  const sp = useSearchParams();
  const val = sp.get(name) || fallback;
  return <span id={id}>{val}</span>;
}
