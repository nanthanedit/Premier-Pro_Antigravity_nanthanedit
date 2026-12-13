import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEST_PORT = 47992;

const proc = spawn("node", [path.join(__dirname, "mcp-server.mjs")], {
  env: { ...process.env, ANTIGRAVITY_EDIT_PORT: String(TEST_PORT) },
  stdio: ["pipe", "pipe", "pipe"]
});

let buffer = "";
const pendingResponses = new Map();

proc.stdout.on("data", (chunk) => {
  buffer += chunk.toString("utf8");
  const lines = buffer.split(/\r?\n/);
  buffer = lines.pop() || "";
  for (const line of lines) {
    if (!line.trim()) continue;
    const msg = JSON.parse(line);
    if (msg.id !== undefined && pendingResponses.has(msg.id)) {
      pendingResponses.get(msg.id)(msg);
      pendingResponses.delete(msg.id);
    }
  }
});

let nextId = 1;
function rpc(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`RPC timeout for ${method}`)), 8000);
    pendingResponses.set(id, (msg) => {
      clearTimeout(t);
      resolve(msg);
    });
    proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}

try {
  const initRes = await rpc("initialize", { protocolVersion: "2024-11-05" });
  assert.equal(initRes.result.serverInfo.name, "antigravity-edit");

  const listRes = await rpc("tools/list");
  assert.equal(listRes.result.tools.length, 17);

  // 1. Test HTTP bridge channel
  const hb = await fetch(`http://127.0.0.1:${TEST_PORT}/heartbeat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ running: true, appVersion: "26.0.2", projectName: "Dec_2026.prproj", sequenceName: "AG_Edit_RoughCut_Backup" })
  });
  assert.equal(hb.status, 200);

  const callPromise = rpc("tools/call", {
    name: "premiere_get_timeline_state",
    arguments: { timeoutMs: 4000 }
  });

  let job = null;
  for (let i = 0; i < 20; i++) {
    const nextRes = await fetch(`http://127.0.0.1:${TEST_PORT}/next`);
    if (nextRes.status === 200) {
      job = await nextRes.json();
      break;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(job && job.script.includes("activeSequence"));

  const postRes = await fetch(`http://127.0.0.1:${TEST_PORT}/result`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: job.id,
      ok: true,
      parsed: { ok: true, result: { sequenceName: "AG_Edit_RoughCut_Backup", videoTracks: [] } }
    })
  });
  assert.equal(postRes.status, 200);

  const tlRes = await callPromise;
  const tlData = JSON.parse(tlRes.result.content[0].text);
  assert.equal(tlData.executed, true);
  assert.equal(tlData.via, "cep-http");
  assert.equal(tlData.response.result.sequenceName, "AG_Edit_RoughCut_Backup");

  // 2. Test File-Queue fallback channel
  const bridgeDir = path.join(__dirname, "bridge");
  const queueDir = path.join(bridgeDir, "queue");
  const resultsDir = path.join(bridgeDir, "results");
  fs.writeFileSync(
    path.join(bridgeDir, "cep-heartbeat.json"),
    JSON.stringify({ timestamp: Date.now() + 5000, running: true, appVersion: "26.0.2", projectName: "Dec_2026.prproj", sequenceName: "AG_Edit_RoughCut_Backup" })
  );

  const fileCallPromise = rpc("tools/call", {
    name: "premiere_get_project_info",
    arguments: { timeoutMs: 4000 }
  });

  let queuedJob = null;
  for (let i = 0; i < 25; i++) {
    const files = fs.readdirSync(queueDir).filter((f) => f.startsWith("cmd_") && f.endsWith(".json"));
    if (files.length > 0) {
      queuedJob = JSON.parse(fs.readFileSync(path.join(queueDir, files[0]), "utf8"));
      fs.unlinkSync(path.join(queueDir, files[0]));
      break;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(queuedJob && queuedJob.id);

  const resFile = path.join(resultsDir, `${queuedJob.id}.json`);
  fs.writeFileSync(resFile, JSON.stringify({ ok: true, result: { projectName: "Dec_2026.prproj" } }));

  const projRes = await fileCallPromise;
  const projData = JSON.parse(projRes.result.content[0].text);
  assert.equal(projData.executed, true);
  assert.equal(projData.via, "file-bridge");
  assert.equal(projData.response.result.projectName, "Dec_2026.prproj");

  // Clean up test files
  for (const f of [resFile, path.join(bridgeDir, "cep-heartbeat.json"), path.join(bridgeDir, "pending.json"), path.join(bridgeDir, "pending.jsx")]) {
    try { fs.unlinkSync(f); } catch {}
  }

  console.log("ALL DUAL-CHANNEL BRIDGE TESTS PASSED");
} finally {
  proc.kill();
}
