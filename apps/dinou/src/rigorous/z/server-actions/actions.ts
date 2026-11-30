"use server";

import { createHash } from "node:crypto";
import { getContext, redirect } from "dinou";
import {
  getRigorousState,
  mutateRigorousState,
} from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

export async function z92ProgressiveFormAction(formData: FormData) {
  const note = String(formData.get("note") ?? "").trim() || "empty";
  mutateRigorousState({
    z92ProgressiveCount: getRigorousState().z92ProgressiveCount + 1,
    z92LastProgressiveNote: note,
  });
  return redirect(`/rigorous/z/server-actions?prog=${encodeURIComponent(note)}`);
}

export type Z92TodoState = {
  items: string[];
  error: string | null;
};

export async function z92OptimisticTodoAction(
  prevState: Z92TodoState,
  formData: FormData
): Promise<Z92TodoState> {
  const title = String(formData.get("title") ?? "").trim();
  const shouldFail = formData.get("fail") === "1";
  await sleep(250);
  if (shouldFail || !title) {
    return {
      items: prevState.items,
      error: "VALIDATION_FAILED_Z92",
    };
  }
  const s = getRigorousState();
  const nextItems = [...prevState.items, title];
  mutateRigorousState({ z92TodoItems: [...s.z92TodoItems, title] });
  return { items: nextItems, error: null };
}

export async function z92UploadBinaryAction(
  prevState: { ok: boolean; summary: string },
  formData: FormData
) {
  const keys = Array.from(formData.keys());
  const leakedKeys = keys.filter((k) => k.startsWith("__dinou_") || k.startsWith("$ACTION_"));
  const binFile = formData.get("binFile") as File | null;
  const extraFile = formData.get("extraFile") as File | null;
  if (!binFile || !extraFile) {
    return {
      ok: false,
      summary: "missing-files",
      fileName: "",
      byteLen: 0,
      sha256: "",
      extraLen: 0,
      extraSha256: "",
      leakedKeys,
      prevSummary: prevState?.summary ?? "",
    };
  }
  const buf1 = Buffer.from(await binFile.arrayBuffer());
  const buf2 = Buffer.from(await extraFile.arrayBuffer());
  const sha256 = createHash("sha256").update(buf1).digest("hex");
  const extraSha256 = createHash("sha256").update(buf2).digest("hex");
  return {
    ok: true,
    summary: `uploaded:${binFile.name}:${buf1.length}+${buf2.length}`,
    fileName: binFile.name,
    byteLen: buf1.length,
    sha256,
    extraLen: buf2.length,
    extraSha256,
    leakedKeys,
    prevSummary: prevState?.summary ?? "",
  };
}

export type Z92RichPayload = {
  date: Date;
  map: Map<string, number>;
  set: Set<string>;
  big: bigint;
  bytes: Uint8Array;
  undef: undefined;
  undefTuple: [number, undefined, number];
};

export async function z92EchoRichTypesAction(payload: Z92RichPayload) {
  const isDate = payload.date instanceof Date && !Number.isNaN(payload.date.getTime());
  const isMap = payload.map instanceof Map && payload.map.get("a") === 1 && payload.map.get("b") === 2;
  const isSet = payload.set instanceof Set && payload.set.has("x") && payload.set.has("y");
  const isBigInt = typeof payload.big === "bigint" && payload.big === 9007199254740993123456n;
  const isUint8 =
    payload.bytes instanceof Uint8Array &&
    payload.bytes.length === 4 &&
    payload.bytes[0] === 0 &&
    payload.bytes[3] === 255;
  const isUndef =
    payload.undef === undefined &&
    Array.isArray(payload.undefTuple) &&
    payload.undefTuple.length === 3 &&
    payload.undefTuple[0] === 1 &&
    payload.undefTuple[1] === undefined &&
    payload.undefTuple[2] === 3;

  return {
    serverChecks: { isDate, isMap, isSet, isBigInt, isUint8, isUndef },
    echoed: {
      date: isDate ? new Date(payload.date.getTime() + 1000) : new Date(0),
      map: isMap ? new Map([...payload.map.entries(), ["srv", 99]]) : new Map<string, number>(),
      set: isSet ? new Set([...payload.set.values(), "srv"]) : new Set<string>(),
      big: isBigInt ? payload.big + 1n : 0n,
      bytes: isUint8 ? new Uint8Array([9, 8, ...payload.bytes]) : new Uint8Array(),
      undef: undefined,
      undefTuple: [1, undefined, 3] as [number, undefined, number],
    },
  };
}

export async function z92MutateCookieAAction() {
  await sleep(40);
  const ctx = getContext();
  ctx?.res?.cookie("z92_session_a", "alpha_ok", { path: "/" });
  return { ok: true as const, which: "A" };
}

export async function z92MutateCookieBAction() {
  await sleep(15);
  const ctx = getContext();
  ctx?.res?.clearCookie("z92_session_b", { path: "/" });
  ctx?.res?.cookie("z92_session_c", "gamma_ok", { path: "/" });
  return { ok: true as const, which: "B" };
}
