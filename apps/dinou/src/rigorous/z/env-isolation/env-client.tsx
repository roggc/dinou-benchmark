"use client";

import { formatPublicBadge } from "./shared-helper";

export function Z94EnvClient() {
  const pubDirect = process.env.DINOU_PUBLIC_Z94_LABEL;
  const directSec = process.env.Z94_SECRET_DB_TOKEN;
  const envObj: Record<string, string | undefined> =
    typeof process !== "undefined" && process.env
      ? (process.env as Record<string, string | undefined>)
      : {};
  const { Z94_SECRET_DB_TOKEN: destrSec } = envObj;
  const bracketKey = "Z94_SECRET_" + "DB_TOKEN";
  const bracketSec = envObj[bracketKey];
  const aliasEnv = envObj;
  const aliasSec = aliasEnv.Z94_API_PRIVATE_KEY;

  return (
    <div id="z94-client" style={{ marginTop: 8 }}>
      <div id="z94-client-pub">{formatPublicBadge(pubDirect)}</div>
      <div id="z94-client-direct-sec">{String(directSec)}</div>
      <div id="z94-client-destr-sec">{String(destrSec)}</div>
      <div id="z94-client-bracket-sec">{String(bracketSec)}</div>
      <div id="z94-client-alias-sec">{String(aliasSec)}</div>
    </div>
  );
}
