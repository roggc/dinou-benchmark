"use client";

import { useState } from "react";
import Link from "next/link";
import { z105IncrementAction } from "./actions";

export function Z105CspClientPanel() {
  const [clientCount, setClientCount] = useState(0);
  const [actionCount, setActionCount] = useState(0);
  const [actionTag, setActionTag] = useState("idle");

  async function onServerAction() {
    const res = await z105IncrementAction("csp-ok");
    setActionCount(res.count);
    setActionTag(res.tag);
  }

  return (
    <div id="z105-client-panel">
      <div id="z105-client-count">{clientCount}</div>
      <button id="btn-z105-client" type="button" onClick={() => setClientCount((c) => c + 1)}>
        Increment Client
      </button>
      <div id="z105-action-count">{actionCount}</div>
      <div id="z105-action-tag">{actionTag}</div>
      <button id="btn-z105-action" type="button" onClick={onServerAction}>
        Run Server Action
      </button>
      <div>
        <Link id="link-z105-to-b" href="/rigorous/z/csp-nonce/b">
          Go to CSP Page B
        </Link>
      </div>
    </div>
  );
}

export function Z105PageBClient() {
  const [count, setCount] = useState(0);
  return (
    <div id="z105-page-b-client">
      <div id="z105-b-count">{count}</div>
      <button id="btn-z105-b-count" type="button" onClick={() => setCount((c) => c + 1)}>
        Increment B
      </button>
      <div>
        <Link id="link-z105-back" href="/rigorous/z/csp-nonce">
          Back to CSP PPR
        </Link>
      </div>
    </div>
  );
}

export function Z105SsrClient() {
  const [clicks, setClicks] = useState(0);
  return (
    <div id="z105-ssr-client">
      <div id="z105-ssr-clicks">{clicks}</div>
      <button id="btn-z105-ssr-click" type="button" onClick={() => setClicks((c) => c + 1)}>
        Click SSR
      </button>
    </div>
  );
}
