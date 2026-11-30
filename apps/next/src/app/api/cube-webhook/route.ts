import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { mutateRigorousState } from "@/shared/lib/rigorous-state";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (body?.mutate && typeof body.mutate === "object") {
      mutateRigorousState(body.mutate);
    }
    const op = String(body?.op || "");
    const target = String(body?.target || "");
    if (op === "tag") {
      revalidateTag(target, { expire: 0 });
    } else if (op === "layout") {
      revalidateTag(`layout:${target}`, { expire: 0 });
    } else if (op === "page") {
      revalidateTag(`page:${target}`, { expire: 0 });
    } else if (op === "path") {
      revalidateTag(`subtree:${target}`, { expire: 0 });
      revalidateTag(`layout:${target}`, { expire: 0 });
      revalidateTag(`page:${target}`, { expire: 0 });
      revalidatePath(target);
    } else {
      return NextResponse.json({ ok: false, error: `unknown op: ${op}` }, { status: 400 });
    }
    return NextResponse.json({ ok: true, surface: "next-route-handler-webhook", op, target });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
