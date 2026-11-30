import { readServerSecretStatus } from "./shared-helper";
import { Z94EnvClient } from "./env-client";

export default function Z94EnvIsolationPage() {
  const serverStatus = readServerSecretStatus();
  return (
    <div id="z94-page" style={{ padding: 16 }}>
      <h1>Z94 Env &amp; Secret Isolation</h1>
      <div id="z94-server-secret-ok">{serverStatus}</div>
      <Z94EnvClient />
    </div>
  );
}
