import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const env = { ...loadEnv("production", root, ""), ...process.env };

function required(name) {
  const value = env[name]?.trim();
  if (!value || value.includes("YOUR_")) throw new Error(`Set ${name} before deploying.`);
  return value;
}

function run(command, args, capture = false) {
  const result = spawnSync(command, args, {
    cwd: root,
    env,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed (exit ${result.status}).`);
  return result.stdout?.trim();
}

try {
  const folder = required("YC_FOLDER_ID");
  const registry = required("YC_REGISTRY_ID");
  const container = required("YC_CONTAINER_ID");
  const runtimeAccount = required("YC_RUNTIME_SERVICE_ACCOUNT_ID");
  const gatewayAccount = required("YC_GATEWAY_SERVICE_ACCOUNT_ID");
  const supabaseUrl = required("VITE_SUPABASE_URL");
  const supabaseKey = required("VITE_SUPABASE_PUBLISHABLE_KEY");
  const gateway = env.YC_GATEWAY_NAME || "aura-academy";
  // Resource IDs are inserted into YAML, so reject unexpected syntax.
  for (const id of [folder, registry, container, runtimeAccount, gatewayAccount]) {
    if (!/^[a-z0-9]+$/.test(id)) throw new Error("Yandex resource IDs must be alphanumeric.");
  }
  const tag = env.YC_IMAGE_TAG || `deploy-${Date.now()}`;
  if (!/^[\w][\w.-]{0,127}$/.test(tag)) throw new Error("Invalid YC_IMAGE_TAG.");
  const image = `cr.yandex/${registry}/aura-academy:${tag}`;
  const yc = (args, capture = false) => run("yc", [...args, "--folder-id", folder], capture);

  run("docker", ["info"], true);
  yc(["serverless", "container", "get", container, "--format", "json"], true);
  yc(["container", "registry", "get", registry, "--format", "json"], true);
  // An unsuccessful listing aborts instead of being mistaken for a missing gateway.
  const gateways = JSON.parse(yc(["serverless", "api-gateway", "list", "--format", "json"], true));
  const existingGateway = gateways.find((item) => item.name === gateway);
  yc(["container", "registry", "configure-docker"]);
  run("docker", [
    "buildx",
    "build",
    "--platform",
    "linux/amd64",
    "--provenance=false",
    "--load",
    "--build-arg",
    `VITE_SUPABASE_URL=${supabaseUrl}`,
    "--build-arg",
    `VITE_SUPABASE_PUBLISHABLE_KEY=${supabaseKey}`,
    "--build-arg",
    `VITE_WEB_PUSH_PUBLIC_KEY=${env.VITE_WEB_PUSH_PUBLIC_KEY || ""}`,
    "--tag",
    image,
    ".",
  ]);
  run("docker", ["push", image]);
  yc([
    "serverless",
    "container",
    "revision",
    "deploy",
    "--container-id",
    container,
    "--image",
    image,
    "--cores",
    "1",
    "--core-fraction",
    "100",
    "--memory",
    "1GB",
    "--concurrency",
    "8",
    "--execution-timeout",
    "30s",
    "--runtime",
    "http",
    "--service-account-id",
    runtimeAccount,
  ]);

  const directory = mkdtempSync(join(tmpdir(), "aura-yandex-"));
  try {
    const spec = readFileSync(join(root, "deploy/yandex/api-gateway.yaml"), "utf8")
      .replaceAll("__CONTAINER_ID__", container)
      .replaceAll("__GATEWAY_SERVICE_ACCOUNT_ID__", gatewayAccount);
    const path = join(directory, "api-gateway.yaml");
    writeFileSync(path, spec);
    if (existingGateway) {
      yc(["serverless", "api-gateway", "update", existingGateway.id, "--spec", path]);
    } else {
      yc(["serverless", "api-gateway", "create", "--name", gateway, "--spec", path]);
    }
    yc(["serverless", "api-gateway", "get", "--name", gateway]);
    console.log(`Deployed ${image}. Test the gateway domain printed above.`);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
