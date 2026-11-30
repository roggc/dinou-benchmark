import { connection } from "next/server";

export const instant = false;

export default async function Z95FlakyPage() {
  await connection();
  return <div id="z95-flaky-ok">FLAKY_RECOVERED_OK</div>;
}
