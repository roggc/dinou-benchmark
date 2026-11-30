"use client";

import { useState } from "react";
import Link from "next/link";
import {
  z91OpenRedirectAction,
  z91PingAction,
  z91ThrowSecretAction,
} from "./actions";

export function Z91SecurityClient({ pingCount }: { pingCount: number }) {
  const [pingOut, setPingOut] = useState(`init:${pingCount}`);
  const [errOut, setErrOut] = useState("none");
  const [redirOut, setRedirOut] = useState("idle");

  return (
    <div id="z91-harness" style={{ padding: 16 }}>
      <h1>Z91 Security Hardening Harness</h1>
      <div id="z91-ping-out">{pingOut}</div>
      <div id="z91-sf-err-out">{errOut}</div>
      <div id="z91-redir-out">{redirOut}</div>
      <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
        <button
          id="btn-z91-ping"
          type="button"
          onClick={async () => {
            const res = await z91PingAction("legit");
            setPingOut(`ok:${res.tag}:${res.count}`);
          }}
        >
          Ping Action
        </button>
        <button
          id="btn-z91-throw"
          type="button"
          onClick={async () => {
            try {
              await z91ThrowSecretAction();
              setErrOut("unexpected-success");
            } catch (e: unknown) {
              const msg = e instanceof Error ? e.message : String(e);
              setErrOut(`caught:${msg}`);
            }
          }}
        >
          Throw Secret Action
        </button>
        <button
          id="btn-z91-redir-proto"
          type="button"
          onClick={async () => {
            setRedirOut("running-proto");
            await z91OpenRedirectAction("//evil.invalid/pwn");
          }}
        >
          Open Redirect //
        </button>
        <button
          id="btn-z91-redir-backslash"
          type="button"
          onClick={async () => {
            setRedirOut("running-backslash");
            await z91OpenRedirectAction("/\\evil.invalid/pwn");
          }}
        >
          Open Redirect /\
        </button>
        <button
          id="btn-z91-redir-js"
          type="button"
          onClick={async () => {
            setRedirOut("running-js");
            await z91OpenRedirectAction("javascript:window.__Z91_XSS__=1");
          }}
        >
          Open Redirect js:
        </button>
        <Link id="link-z91-err-boundary" href="/rigorous/z/security/err-ssr-boundary?boom=1">
          Soft-Nav Broken Boundary
        </Link>
      </div>
    </div>
  );
}
