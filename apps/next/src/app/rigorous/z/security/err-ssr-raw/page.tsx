import { connection } from "next/server";

export const instant = false;

export default async function Z91ErrSsrRawPage({
  searchParams,
}: {
  searchParams: Promise<{ boom?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  if (sp?.boom === "1") {
    throw new Error("SECRET_DB_PASSWORD_LEAK_Z91_SSR_RAW");
  }
  return <div id="z91-err-ssr-raw-ok">ok</div>;
}
