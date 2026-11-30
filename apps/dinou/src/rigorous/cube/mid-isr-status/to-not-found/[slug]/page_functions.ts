import { getRigorousState } from "@/shared/lib/rigorous-state";

export const ppr = true;
export const revalidate = 3600;
export const tags = ["cube-mis-nf"];

export function getStaticPaths() {
  return ["promo-2026"];
}

export function validateParams(params?: { slug?: string }) {
  if (!params || params.slug !== "promo-2026") return false;
  return !getRigorousState().cubeMisTriggerNotFound;
}

export function getCacheTags() {
  return ["cube-mis-nf"];
}
