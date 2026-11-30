"use client";

import { useActionState, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Link, refreshSlot, useSearchParams, type DinouLinkTarget } from "dinou";
import { z96BumpSlotAction, z96CompilerAction, type Z96ActionState } from "./actions";

function CompilerMemoChild({ staticProp }: { staticProp: string }) {
  const countRef = useRef(0);
  const spanRef = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    countRef.current += 1;
    if (spanRef.current) {
      spanRef.current.textContent = String(countRef.current);
    }
  });
  return (
    <div id="z96-memo-child">
      {staticProp} · renders=<span id="z96-memo-renders" ref={spanRef}>0</span>
    </div>
  );
}

function CompilerMemoParent() {
  const [parentCount, setParentCount] = useState(0);
  return (
    <div id="z96-memo-parent">
      <button id="btn-z96-parent-inc" type="button" onClick={() => setParentCount((c) => c + 1)}>
        Inc Memo Parent
      </button>
      <span id="z96-parent-count">{parentCount}</span>
      <CompilerMemoChild staticProp="fixed" />
    </div>
  );
}

function CompilerNoMemoChild({ staticProp }: { staticProp: string }) {
  "use no memo";
  const countRef = useRef(0);
  const spanRef = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    countRef.current += 1;
    if (spanRef.current) {
      spanRef.current.textContent = String(countRef.current);
    }
  });
  return (
    <div id="z96-nomemo-child">
      {staticProp} · renders=<span id="z96-nomemo-renders" ref={spanRef}>0</span>
    </div>
  );
}

function CompilerNoMemoParent() {
  "use no memo";
  const [noMemoCount, setNoMemoCount] = useState(0);
  return (
    <div id="z96-nomemo-parent" style={{ marginTop: 8 }}>
      <button id="btn-z96-nomemo-inc" type="button" onClick={() => setNoMemoCount((c) => c + 1)}>
        Inc NoMemo Parent
      </button>
      <span id="z96-nomemo-count">{noMemoCount}</span>
      <CompilerNoMemoChild staticProp="fixed" />
    </div>
  );
}

export function Z96ReactCompilerClient() {
  const sp = useSearchParams();
  const q = sp.get("q") || "init";
  const [actionState, dispatchAction] = useActionState<Z96ActionState, FormData>(
    z96CompilerAction,
    { count: 0, last: "none" }
  );
  const [optLabel, setOptLabel] = useOptimistic(actionState.last, (_curr, next: string) => `${next}(opt)`);
  const [isPending, startTransition] = useTransition();

  return (
    <div id="z96-client" style={{ marginTop: 8 }}>
      <CompilerMemoParent />
      <CompilerNoMemoParent />

      <section id="z96-r19-interop" style={{ marginTop: 12 }}>
        <form
          id="z96-action-form"
          action={(fd: FormData) => {
            const note = String(fd.get("note") ?? "").trim();
            if (note) setOptLabel(note);
            dispatchAction(fd);
          }}
        >
          <input id="z96-action-input" name="note" defaultValue="" />
          <button id="btn-z96-action-submit" type="submit">
            Run Compiler Action
          </button>
        </form>
        <div id="z96-action-out">{`${actionState.count}:${optLabel}`}</div>

        <div style={{ marginTop: 8 }}>
          Query q: <span id="z96-search-q">{q}</span>{" "}
          <Link
            id="link-z96-query"
            href={"/rigorous/z/react-compiler?q=compiled96" as DinouLinkTarget}
            scroll={false}
          >
            Set q=compiled96
          </Link>
        </div>

        <div style={{ marginTop: 8 }}>
          <button
            id="btn-z96-slot-refresh"
            type="button"
            disabled={isPending}
            onClick={() => {
              startTransition(async () => {
                await z96BumpSlotAction(961);
                refreshSlot("z96-compiler-slot");
              });
            }}
          >
            Bump &amp; Refresh Slot
          </button>
        </div>
      </section>
    </div>
  );
}
