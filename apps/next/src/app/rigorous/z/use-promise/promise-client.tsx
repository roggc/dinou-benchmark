"use client";

import { Suspense, use, useState } from "react";
import { RigorousHoleErrorBoundary } from "@/shared/components/rigorous-ui";

export type Z101PromisePayload = {
  label: string;
  seq: number;
};

export type Z101PprPayload = {
  user: string;
  seq: number;
};

function FastPromiseReader({ promise }: { promise: Promise<Z101PromisePayload> }) {
  const data = use(promise);
  return <div id="z101-fast-value">{`${data.label}:${data.seq}`}</div>;
}

function SlowPromiseReader({ promise }: { promise: Promise<Z101PromisePayload> }) {
  const data = use(promise);
  return <div id="z101-slow-value">{`${data.label}:${data.seq}`}</div>;
}

export function Z101PromiseConsumer({
  fastPromise,
  slowPromise,
}: {
  fastPromise: Promise<Z101PromisePayload>;
  slowPromise: Promise<Z101PromisePayload>;
}) {
  const [clicks, setClicks] = useState(0);

  return (
    <div id="z101-consumer">
      <div>
        <button id="z101-client-btn" type="button" onClick={() => setClicks((c) => c + 1)}>
          Click Z101
        </button>
        <span id="z101-client-count">{clicks}</span>
      </div>
      <Suspense fallback={<div id="z101-fast-fb">Loading fast promise...</div>}>
        <FastPromiseReader promise={fastPromise} />
      </Suspense>
      <div id="z101-slow-container">
        <RigorousHoleErrorBoundary id="z101-slow-err">
          <Suspense fallback={<div id="z101-slow-fb">Loading slow promise...</div>}>
            <SlowPromiseReader promise={slowPromise} />
          </Suspense>
        </RigorousHoleErrorBoundary>
      </div>
    </div>
  );
}

function PprPromiseReader({ promise }: { promise: Promise<Z101PprPayload> }) {
  const data = use(promise);
  return <div id="z101-ppr-promise-val">{`ppr:${data.user}:${data.seq}`}</div>;
}

export function Z101PprPromiseConsumer({
  userPromise,
}: {
  userPromise: Promise<Z101PprPayload>;
}) {
  const [clicks, setClicks] = useState(0);
  return (
    <div id="z101-ppr-consumer">
      <button id="z101-ppr-client-btn" type="button" onClick={() => setClicks((c) => c + 1)}>
        Click PPR
      </button>
      <span id="z101-ppr-client-count">{clicks}</span>
      <Suspense fallback={<div id="z101-ppr-promise-fb">Loading PPR promise...</div>}>
        <PprPromiseReader promise={userPromise} />
      </Suspense>
    </div>
  );
}
