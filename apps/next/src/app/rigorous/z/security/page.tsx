import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { Z91SecurityClient } from "./security-client";

export const instant = false;

export default async function Z91SecurityPage() {
  await connection();
  const s = getRigorousState();
  return <Z91SecurityClient pingCount={s.z91PingCount} />;
}
