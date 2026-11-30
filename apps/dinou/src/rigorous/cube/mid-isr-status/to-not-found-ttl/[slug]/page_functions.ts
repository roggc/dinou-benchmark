import { getRigorousState } from "@/shared/lib/rigorous-state";

export const ppr = true;
export const revalidate = 1;
export const tags = ["cube-mis-nf-ttl"];

export function getStaticPaths() {
  return ["flash-sale"];
}

export function validateParams(params?: { slug?: string }) {
  if (!params || params.slug !== "flash-sale") return false;
  return !getRigorousState().cubeMisTriggerNotFoundTtl;
}

export function getCacheTags() {
  return ["cube-mis-nf-ttl"];
}
