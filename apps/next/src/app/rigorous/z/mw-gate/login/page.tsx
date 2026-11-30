import { Suspense } from "react";
import Link from "next/link";
import { Z103LoginControls } from "../mw-gate-client";

async function Z103LoginFrom({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const sp = await searchParams;
  const from = typeof sp?.from === "string" && sp.from ? sp.from : "direct";
  return <span id="z103-login-from">{from}</span>;
}

export default function Z103LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  return (
    <section id="z103-login-view" style={{ padding: 12 }}>
      <h2>Z103 Login Gate</h2>
      <div>
        From:{" "}
        <Suspense fallback={<span id="z103-login-from">loading</span>}>
          <Z103LoginFrom searchParams={searchParams} />
        </Suspense>
      </div>
      <Z103LoginControls />
      <div style={{ marginTop: 8 }}>
        <Link id="link-z103-after-login" href="/rigorous/z/mw-gate/protected" prefetch={false}>
          Continue to Protected
        </Link>
        {" | "}
        <Link id="link-z103-back-public" href="/rigorous/z/mw-gate/public">
          Back to Public
        </Link>
      </div>
    </section>
  );
}
