export const ppr = true;
export const revalidate = 3600;
export const allowISG = false;

export function getStaticPaths() {
  return ["known"];
}
