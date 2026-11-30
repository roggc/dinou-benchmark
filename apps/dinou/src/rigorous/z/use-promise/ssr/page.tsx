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

export default function Z101SsrPromisePage() {
  const s = getRigorousState();
  const fastPromise = makeFastPromise(s.z101PromiseSeq);
  const slowPromise = makeSlowPromise(s.z101PromiseSeq, s.z101DelayMs, s.z101ShouldReject);

  return (
    <div id="z101-ssr-page">
      <h2>Z101 Server → Client use(promise) SSR</h2>
      <Z101PromiseConsumer fastPromise={fastPromise} slowPromise={slowPromise} />
    </div>
  );
}
