export function readServerSecretStatus(): string {
  const db = process.env.Z94_SECRET_DB_TOKEN;
  const api = process.env.Z94_API_PRIVATE_KEY;
  return db === "CANARY_PRIVATE_9F8E7D6C" && api === "CANARY_SECRET_1A2B3C"
    ? "server-secrets:ok"
    : "server-secrets:missing";
}

export function formatPublicBadge(label: string | undefined): string {
  return label ? `pub:${label}` : "pub:missing";
}
