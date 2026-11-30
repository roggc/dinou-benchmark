import { redirect } from "dinou";

export const ppr = true;
export const revalidate = 3600;
export const allowISG = true;

export function getStaticPaths() {
  return ["allowed-1"];
}

export function getProps(params?: { id?: string }) {
  if (params?.id === "bounce") {
    return redirect("/rigorous/cube/guards/landed");
  }
  return {
    page: {
      itemLabel: `item:${params?.id ?? "unknown"}`,
    },
  };
}
