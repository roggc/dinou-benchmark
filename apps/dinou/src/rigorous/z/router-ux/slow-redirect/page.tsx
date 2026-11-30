import { redirect } from "dinou";
import { sleep } from "@/shared/lib/data";

export default async function Z95SlowRedirectPage() {
  await sleep(1200);
  return redirect("/rigorous/z/router-ux/redirect-target");
}
