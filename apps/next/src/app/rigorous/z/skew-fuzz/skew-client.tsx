"use client";

import { useState } from "react";
import { z104ValidPingAction } from "./actions";

export function Z104SkewClient({ initialCount }: { initialCount: number }) {
  const [count, setCount] = useState(initialCount);
  const [out, setOut] = useState("idle");

  return (
    <div id="z104-client">
      <button
        id="btn-z104-ping"
        type="button"
        onClick={async () => {
          const res = await z104ValidPingAction("ok");
          if (res?.ok) {
            setCount(res.count);
            setOut(res.pong);
          }
        }}
      >
        Ping Z104
      </button>
      <span id="z104-ping-count" style={{ marginLeft: 8 }}>{count}</span>
      <span id="z104-ping-out" style={{ marginLeft: 8 }}>{out}</span>
    </div>
  );
}
