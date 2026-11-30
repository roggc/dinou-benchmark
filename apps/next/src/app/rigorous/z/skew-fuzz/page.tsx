import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { Z104SkewClient } from "./skew-client";

async function Z104Body() {
  await connection();
  const s = getRigorousState();
  return <Z104SkewClient initialCount={s.z104PingCount} />;
}

export default function Z104SkewFuzzPage() {
  return (
    <section id="z104-page" style={{ padding: 12 }}>
      <h2>Z104 Deployment Skew, Fuzz & SSE</h2>
      <Suspense fallback={<div>Loading Z104...</div>}>
        <Z104Body />
      </Suspense>
    </section>
  );
}
