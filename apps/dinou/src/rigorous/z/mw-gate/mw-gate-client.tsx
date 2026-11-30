"use client";

import { useState } from "react";
import { z103ProtectedMutateAction, z103SignInAction } from "./actions";

export function Z103LoginControls() {
  const [status, setStatus] = useState("idle");

  return (
    <div id="z103-login-controls" style={{ marginTop: 8 }}>
      <button
        id="btn-z103-login"
        type="button"
        onClick={async () => {
          const res = await z103SignInAction();
          setStatus(res.ok ? "signed-in" : "failed");
        }}
      >
        Sign In Z103
      </button>
      <span id="z103-login-status" style={{ marginLeft: 8 }}>
        {status}
      </span>
    </div>
  );
}

export function Z103ProtectedControls({ initialCount }: { initialCount: number }) {
  const [count, setCount] = useState(initialCount);

  return (
    <div id="z103-protected-controls" style={{ marginTop: 8 }}>
      <button
        id="btn-z103-protected-mutate"
        type="button"
        onClick={async () => {
          const res = await z103ProtectedMutateAction();
          if (res?.ok) setCount(res.count);
        }}
      >
        Mutate Protected Z103
      </button>
      <span id="z103-protected-live-count" style={{ marginLeft: 8 }}>
        {count}
      </span>
    </div>
  );
}
