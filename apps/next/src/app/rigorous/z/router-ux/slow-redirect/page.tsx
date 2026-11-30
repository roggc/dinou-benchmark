import { connection } from "next/server";
import { redirect } from "next/navigation";
import { sleep } from "@/shared/lib/data";

export const instant = false;

export default async function Z95SlowRedirectPage() {
  await connection();
  await sleep(1200);
  redirect("/rigorous/z/router-ux/redirect-target");
}
