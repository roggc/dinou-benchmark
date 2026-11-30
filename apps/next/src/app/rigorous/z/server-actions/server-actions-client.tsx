"use client";

import { useActionState, useOptimistic, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import {
  z92EchoRichTypesAction,
  z92MutateCookieAAction,
  z92MutateCookieBAction,
  z92OptimisticTodoAction,
  z92UploadBinaryAction,
  type Z92TodoState,
} from "./actions";

function Z92TodoSubmitButton() {
  const { pending } = useFormStatus();
  return (
    <>
      <span id="z92-opt-pending">{pending ? "pending:true" : "pending:false"}</span>
      <button id="btn-z92-opt-submit" type="submit" disabled={pending}>
        Add Todo
      </button>
    </>
  );
}

export function Z92ServerActionsClient({
  initialTodos,
}: {
  initialTodos: string[];
}) {
  const router = useRouter();
  const [todoState, dispatchTodo] = useActionState<Z92TodoState, FormData>(
    z92OptimisticTodoAction,
    { items: initialTodos, error: null }
  );
  const [optimisticTodos, addOptimisticTodo] = useOptimistic<string[], string>(
    todoState.items,
    (curr, title) => [...curr, `${title} (pending)`]
  );

  const [binOut, setBinOut] = useState("idle");
  const [richOut, setRichOut] = useState("idle");
  const [cookieStatus, setCookieStatus] = useState("idle");

  return (
    <div id="z92-client" style={{ marginTop: 12 }}>
      <section id="z92-optimistic-sec">
        <h2>Optimistic + ActionState + FormStatus</h2>
        <form
          id="z92-opt-form"
          action={(fd: FormData) => {
            const title = String(fd.get("title") ?? "").trim();
            if (title) {
              addOptimisticTodo(title);
            }
            dispatchTodo(fd);
          }}
        >
          <input id="z92-opt-input" name="title" defaultValue="" />
          <label>
            <input id="z92-opt-fail" type="checkbox" name="fail" value="1" /> Fail
          </label>
          <Z92TodoSubmitButton />
        </form>
        <div id="z92-opt-error">{todoState.error ?? "none"}</div>
        <ul id="z92-opt-list">
          {optimisticTodos.map((item, idx) => (
            <li key={`${item}-${idx}`}>{item}</li>
          ))}
        </ul>
      </section>

      <section id="z92-binary-sec" style={{ marginTop: 12 }}>
        <button
          id="btn-z92-upload-bin"
          type="button"
          onClick={async () => {
            const bytes256 = new Uint8Array(256);
            for (let i = 0; i < 256; i++) bytes256[i] = i;
            const extraBytes = new Uint8Array([0xde, 0xad, 0xbe, 0xef, 0x00, 0xff]);
            const callerFd = new FormData();
            callerFd.append(
              "binFile",
              new File([bytes256], "café-🚀.bin", { type: "application/octet-stream" })
            );
            callerFd.append(
              "extraFile",
              new File([extraBytes], "extra-2.bin", { type: "application/octet-stream" })
            );
            const res = await z92UploadBinaryAction(
              { ok: false, summary: "prev-ctx-92" },
              callerFd
            );
            const callerKeysAfter = Array.from(callerFd.keys());
            setBinOut(JSON.stringify({ ...res, callerKeysAfter }));
          }}
        >
          Upload Binary FormData
        </button>
        <pre id="z92-bin-out">{binOut}</pre>
      </section>

      <section id="z92-rich-sec" style={{ marginTop: 12 }}>
        <button
          id="btn-z92-rich-types"
          type="button"
          onClick={async () => {
            try {
              const res = await z92EchoRichTypesAction({
                date: new Date("2026-06-15T12:34:56.789Z"),
                map: new Map([
                  ["a", 1],
                  ["b", 2],
                ]),
                set: new Set(["x", "y"]),
                big: 9007199254740993123456n,
                bytes: new Uint8Array([0, 42, 128, 255]),
                undef: undefined,
                undefTuple: [1, undefined, 3],
              });
              const clientChecks = {
                isDate:
                  res.echoed.date instanceof Date &&
                  res.echoed.date.toISOString() === "2026-06-15T12:34:57.789Z",
                isMap:
                  res.echoed.map instanceof Map &&
                  res.echoed.map.get("a") === 1 &&
                  res.echoed.map.get("srv") === 99,
                isSet:
                  res.echoed.set instanceof Set &&
                  res.echoed.set.has("x") &&
                  res.echoed.set.has("srv"),
                isBigInt:
                  typeof res.echoed.big === "bigint" &&
                  res.echoed.big === 9007199254740993123457n,
                isUint8:
                  res.echoed.bytes instanceof Uint8Array &&
                  res.echoed.bytes.length === 6 &&
                  res.echoed.bytes[0] === 9 &&
                  res.echoed.bytes[5] === 255,
                isUndef:
                  res.echoed.undef === undefined &&
                  Array.isArray(res.echoed.undefTuple) &&
                  res.echoed.undefTuple.length === 3 &&
                  res.echoed.undefTuple[0] === 1 &&
                  res.echoed.undefTuple[1] === undefined &&
                  res.echoed.undefTuple[2] === 3,
              };
              setRichOut(
                JSON.stringify({
                  serverChecks: res.serverChecks,
                  clientChecks,
                })
              );
            } catch (err: unknown) {
              setRichOut(`error:${err instanceof Error ? err.message : String(err)}`);
            }
          }}
        >
          Echo Rich JS Types
        </button>
        <pre id="z92-rich-out">{richOut}</pre>
      </section>

      <section id="z92-cookies-sec" style={{ marginTop: 12 }}>
        <button
          id="btn-z92-cookies"
          type="button"
          onClick={async () => {
            await Promise.all([z92MutateCookieAAction(), z92MutateCookieBAction()]);
            setCookieStatus("mutated");
            router.refresh();
          }}
        >
          Mutate Concurrent Cookies
        </button>
        <span id="z92-cookie-status">{cookieStatus}</span>
      </section>
    </div>
  );
}
