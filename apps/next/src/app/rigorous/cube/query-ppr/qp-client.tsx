"use client";

import { useSearchParams } from "next/navigation";

export function QpSearchParamsReader() {
  const sp = useSearchParams();
  const tab = sp.get("tab") ?? "default";
  const sort = sp.get("sort") ?? "none";
  return (
    <div id="cube-qp-client-sp">
      Client SearchParams: tab=<span id="cube-qp-client-tab">{tab}</span> | sort=
      <span id="cube-qp-client-sort">{sort}</span>
    </div>
  );
}
