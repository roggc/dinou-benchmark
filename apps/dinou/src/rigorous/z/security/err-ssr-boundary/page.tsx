import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function Z91ErrSsrBoundaryPage() {
  const ctx = getContext();
  const s = getRigorousState();
  if (ctx?.req?.query?.boom === "1" || s.z91TriggerErr) {
    throw new Error("SECRET_DB_PASSWORD_LEAK_Z91_SSR_BOUNDARY");
  }
  return <div id="z91-err-ssr-boundary-ok">ok</div>;
}
