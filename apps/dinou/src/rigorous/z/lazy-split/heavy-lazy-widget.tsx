"use client";

import { useState } from "react";

const CHUNK_CANARY = "Z102_HEAVY_LAZY_CHUNK_CANARY_8842";

export default function HeavyLazyWidget({ token }: { token: string }) {
  const [count, setCount] = useState(0);
  return (
    <div id="z102-heavy-widget" data-canary={CHUNK_CANARY}>
      <span id="z102-heavy-token">{token}</span>
      <button id="z102-heavy-btn" type="button" onClick={() => setCount((c) => c + 1)}>
        Bump Heavy
      </button>
      <span id="z102-heavy-count">{count}</span>
    </div>
  );
}
