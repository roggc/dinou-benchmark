export const allowISG = true;

export function getStaticPaths() {
  return ["fast", "slow"];
}

export async function revalidate(params?: { id?: string }) {
  const id = params?.id ?? "";
  if (id === "fast") return 1;
  if (id === "slow") return 3600;
  return 0;
}

export function getCacheTags(params?: { id?: string }) {
  return [`cube-ttl-dyn-${params?.id ?? "unknown"}`];
}
