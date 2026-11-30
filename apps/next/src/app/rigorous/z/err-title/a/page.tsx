import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Z100 Title A",
  description: "Z100 Desc A",
};

export default function Z100PageA() {
  return (
    <div id="z100-page-a" style={{ padding: 16 }}>
      Z100 Page A
      <div>
        <Link id="link-z100-to-crash" href="/rigorous/z/err-title/crash" prefetch={false}>
          Trigger Crash Boundary
        </Link>
      </div>
    </div>
  );
}
