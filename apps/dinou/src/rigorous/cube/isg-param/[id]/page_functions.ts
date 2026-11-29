export const ppr = true;
export const revalidate = 3600;
export const allowISG = true;

export function getStaticPaths() {
  return [];
}

export function getCacheTags(params?: { id?: string }) {
  const id = params?.id || "unknown";
  return [`cube-isg-page-${id}`];
}
