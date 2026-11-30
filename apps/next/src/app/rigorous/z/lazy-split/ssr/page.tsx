import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { Z102LazyHostClient } from "../lazy-host-client";

async function Z102SsrBody() {
  await connection();
  const s = getRigorousState();
  return <Z102LazyHostClient token={`ssr:${s.z102Seq}`} />;
}

export default function Z102LazySsrPage() {
  return (
    <div id="z102-ssr-page">
      <h2>Z102 React.lazy SSR</h2>
      <Suspense fallback={<div>Loading Z102 SSR...</div>}>
        <Z102SsrBody />
      </Suspense>
    </div>
  );
}
