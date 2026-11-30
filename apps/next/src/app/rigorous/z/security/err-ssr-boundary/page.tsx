import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

export const instant = false;

export default async function Z91ErrSsrBoundaryPage({
  searchParams,
}: {
  searchParams: Promise<{ boom?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const s = getRigorousState();
  if (sp?.boom === "1" || s.z91TriggerErr) {
    throw new Error("SECRET_DB_PASSWORD_LEAK_Z91_SSR_BOUNDARY");
  }
  return <div id="z91-err-ssr-boundary-ok">ok</div>;
}
