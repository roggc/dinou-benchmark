import { getRigorousState } from "@/shared/lib/rigorous-state";
import { Z91SecurityClient } from "./security-client";

export default function Z91SecurityPage() {
  const s = getRigorousState();
  return <Z91SecurityClient pingCount={s.z91PingCount} />;
}
