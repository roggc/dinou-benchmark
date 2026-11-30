import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import {
  Z101PromiseConsumer,
  type Z101PromisePayload,
} from "../promise-client";

async function makeFastPromise(seq: number): Promise<Z101PromisePayload> {
  await sleep(20);
  return { label: "fast", seq };
}

async function makeSlowPromise(
  seq: number,
  delayMs: number,
  shouldReject: boolean
): Promise<Z101PromisePayload> {
  await sleep(delayMs);
  if (shouldReject) {
    throw new Error("Z101_SECRET_PROMISE_STACK_CANARY");
  }
  return { label: "slow", seq };
}

async function Z101SsrBody() {
  await connection();
  const s = getRigorousState();
  const fastPromise = makeFastPromise(s.z101PromiseSeq);
  const slowPromise = makeSlowPromise(s.z101PromiseSeq, s.z101DelayMs, s.z101ShouldReject);
  return <Z101PromiseConsumer fastPromise={fastPromise} slowPromise={slowPromise} />;
}

export default function Z101SsrPromisePage() {
  return (
    <div id="z101-ssr-page">
      <h2>Z101 Server → Client use(promise) SSR</h2>
      <Suspense fallback={<div>Loading Z101 SSR...</div>}>
        <Z101SsrBody />
      </Suspense>
    </div>
  );
}
