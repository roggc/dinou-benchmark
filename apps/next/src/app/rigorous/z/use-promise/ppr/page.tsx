import { Suspense } from "react";
import { cookies } from "next/headers";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getZ101PprShellState } from "../../../next-cached-segments";
import {
  Z101PprPromiseConsumer,
  type Z101PprPayload,
} from "../promise-client";

async function makeUserPromise(user: string, seq: number): Promise<Z101PprPayload> {
  await sleep(40);
  return { user, seq };
}

async function Z101PprHole() {
  const c = await cookies();
  const user = c.get("z101_user")?.value || "guest";
  const s = getRigorousState();
  const userPromise = makeUserPromise(user, s.z101PromiseSeq);
  return <Z101PprPromiseConsumer userPromise={userPromise} />;
}

export default async function Z101PprPromisePage() {
  const shell = await getZ101PprShellState();
  return (
    <div id="z101-ppr-page">
      <div id="z101-ppr-shell-seq">{`shell:${shell.z101PprShellSeq}`}</div>
      <Suspense fallback={<div id="z101-ppr-hole-fb">Loading PPR hole...</div>}>
        <Z101PprHole />
      </Suspense>
    </div>
  );
}
