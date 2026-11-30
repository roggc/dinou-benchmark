export const ppr = true;
export const revalidate = 3600;

export function getStaticPaths() {
  return ["café", "hello world"];
}

export function getCacheTags(params?: { category?: string }) {
  const cat = params?.category ?? "unknown";
  return [`enc-cat-${cat}`];
}
