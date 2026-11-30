export const revalidate = 3600;
export function getStaticPaths() {
  return [[], ["guide"], ["guide", "intro"]];
}
