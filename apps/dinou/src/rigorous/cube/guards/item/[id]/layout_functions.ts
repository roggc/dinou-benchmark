export const ppr = true;
export const revalidate = 3600;
export const allowISG = true;

export function getStaticPaths() {
  return ["allowed-1"];
}

export function validateParams(params?: { id?: string }) {
  const id = params?.id ?? "";
  return /^[a-z0-9-]+$/.test(id) && id !== "forbidden";
}
