import { connection } from "next/server";

export const instant = false;

export default async function Z100CrashPage(): Promise<never> {
  await connection();
  throw new Error("Z100_INTENTIONAL_CRASH");
}
