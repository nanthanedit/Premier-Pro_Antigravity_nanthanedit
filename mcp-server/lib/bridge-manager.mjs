import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export class BridgeManager {
  constructor({ baseDir, port = 47821 }) {
    this.baseDir = baseDir;
    this.port = Number(port) || 47821;
    this.bridgeDir = path.join(baseDir, "bridge");
    this.queueDir = path.join(this.bridgeDir, "queue");
    this.scriptsDir = path.join(this.bridgeDir, "scripts");
    this.resultsDir = path.join(this.bridgeDir, "results");
    this.pendingJsonPath = path.join(this.bridgeDir, "pending.json");
    this.pendingJsxPath = path.join(this.bridgeDir, "pending.jsx");
    this.cepHeartbeatPath = path.join(this.bridgeDir, "cep-heartbeat.json");
    this.mcpHeartbeatPath = path.join(this.bridgeDir, "mcp-heartbeat.json");

    fs.mkdirSync(this.queueDir, { recursive: true });
    fs.mkdirSync(this.scriptsDir, { recursive: true });
    fs.mkdirSync(this.resultsDir, { recursive: true });

    this.queue = [];
    this.inFlight = new Map();
    this.lastHeartbeat = null;
    this.httpListening = false;
    this.lastBindError = null;
    this.server = null;
    this.retryTimer = null;
    this.heartbeatTimer = null;
    this.takeoverAttempted = false;
  }

  start() {
    this.#tryListen();
    this.heartbeatTimer = setInterval(() => this.#writeMcpHeartbeat(), 1000);
    this.#writeMcpHeartbeat();
    // Periodically retry binding the fixed port if another process temporarily held it.
    this.retryTimer = setInterval(() => {
      if (!this.httpListening) {
        this.#tryListen();
      }
    }, 3000);
  }

  stop() {
    if (this.retryTimer) clearInterval(this.retryTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.server) {
      try { this.server.close(); } catch {}
    }
    for (const entry of this.inFlight.values()) {
      clearTimeout(entry.timer);
      clearInterval(entry.filePoll);
    }
    this.inFlight.clear();
  }

  #writeMcpHeartbeat() {
    try {
      fs.writeFileSync(
        this.mcpHeartbeatPath,
        JSON.stringify({
          service: "antigravity-edit",
          pid: process.pid,
          port: this.port,
          httpListening: this.httpListening,
          timestamp: Date.now()
        }),
        "utf8"
      );
    } catch {}
  }

  #tryListen() {
    if (this.httpListening) return;
    const srv = http.createServer((req, res) => this.#handleHttp(req, res));
    srv.on("error", (err) => {
      this.lastBindError = err.code || err.message;
      if (err.code === "EADDRINUSE") {
        process.stderr.write(
          `[antigravity-edit] Port ${this.port} in use; attempting graceful takeover & keeping file-queue active.\n`
        );
        if (!this.takeoverAttempted) {
          this.takeoverAttempted = true;
          this.#requestPreviousInstanceShutdown();
        }
      } else {
        process.stderr.write(`[antigravity-edit] HTTP bridge error: ${err.message}\n`);
      }
    });
    srv.listen(this.port, "127.0.0.1", () => {
      this.server = srv;
      this.httpListening = true;
      this.lastBindError = null;
      this.#writeMcpHeartbeat();
      process.stderr.write(
        `[antigravity-edit] HTTP bridge listening on http://127.0.0.1:${this.port}\n`
      );
    });
  }

  #requestPreviousInstanceShutdown() {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: this.port,
        path: "/shutdown",
        method: "POST",
        timeout: 1000
      },
      (res) => {
        res.resume();
        setTimeout(() => this.#tryListen(), 350);
      }
    );
    req.on("error", () => {});
    req.end();
  }

  #readFileHeartbeat() {
    try {
      if (!fs.existsSync(this.cepHeartbeatPath)) return null;
      const raw = fs.readFileSync(this.cepHeartbeatPath, "utf8");
      const data = JSON.parse(raw);
      if (data && typeof data.timestamp === "number") {
        return data;
      }
    } catch {}
    return null;
  }

  getActiveHeartbeat() {
    const fileHb = this.#readFileHeartbeat();
    if (fileHb && (!this.lastHeartbeat || fileHb.timestamp > this.lastHeartbeat.timestamp)) {
      return { ...fileHb, channel: "file-bridge" };
    }
    if (this.lastHeartbeat) {
      return { ...this.lastHeartbeat, channel: "http-bridge" };
    }
    return null;
  }

  isCepConnected() {
    const hb = this.getActiveHeartbeat();
    if (!hb) return false;
    if (hb.running === false) return false;
    return Date.now() - hb.timestamp < 6000;
  }

  getStatus() {
    const hb = this.getActiveHeartbeat();
    return {
      httpListening: this.httpListening,
      httpUrl: `http://127.0.0.1:${this.port}`,
      fixedPort: this.port,
      lastBindError: this.lastBindError,
      cepConnected: this.isCepConnected(),
      bridgeChannel: hb ? hb.channel : "none",
      lastHeartbeat: hb,
      queuedJobs: this.queue.length,
      inFlightJobs: this.inFlight.size,
      bridgeDir: this.bridgeDir,
      pendingJsxPath: this.pendingJsxPath,
      runnerJsxPath: path.join(this.bridgeDir, "run_pending.jsx")
    };
  }

  async enqueueAndRun({ toolName, script, timeoutMs }) {
    const id = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const savedScriptPath = path.join(this.scriptsDir, `${id}_${toolName}.jsx`);
    const queueCmdPath = path.join(this.queueDir, `cmd_${id}.json`);

    fs.writeFileSync(savedScriptPath, script, "utf8");
    fs.writeFileSync(this.pendingJsxPath, script, "utf8");
    fs.writeFileSync(
      this.pendingJsonPath,
      JSON.stringify({ id, toolName, scriptPath: savedScriptPath, createdAt: Date.now() }, null, 2),
      "utf8"
    );
    fs.writeFileSync(
      queueCmdPath,
      JSON.stringify({ id, toolName, script, createdAt: Date.now() }),
      "utf8"
    );

    const effectiveTimeout =
      typeof timeoutMs === "number" && timeoutMs > 0
        ? timeoutMs
        : this.isCepConnected()
          ? 20000
          : 2000;

    const job = { id, toolName, script, savedScriptPath, queueCmdPath, createdAt: Date.now() };
    if (this.httpListening) {
      this.queue.push(job);
    }

    return new Promise((resolve) => {
      const resultFile = path.join(this.resultsDir, `${id}.json`);

      const cleanup = () => {
        clearTimeout(timer);
        clearInterval(filePoll);
        this.inFlight.delete(id);
        try { if (fs.existsSync(queueCmdPath)) fs.unlinkSync(queueCmdPath); } catch {}
      };

      const finish = (payload) => {
        cleanup();
        resolve(payload);
      };

      const filePoll = setInterval(() => {
        if (fs.existsSync(resultFile)) {
          try {
            const raw = fs.readFileSync(resultFile, "utf8");
            const parsed = JSON.parse(raw);
            // Also drop from HTTP queue if file-bridge beat HTTP to it
            this.queue = this.queue.filter((j) => j.id !== id);
            finish({
              executed: true,
              via: "file-bridge",
              id,
              savedScriptPath,
              response: parsed
            });
          } catch {
            // File still flushing; retry next tick
          }
        }
      }, 150);

      const timer = setTimeout(() => {
        this.queue = this.queue.filter((j) => j.id !== id);
        finish({
          executed: false,
          queuedForManualOrPluginRun: true,
          id,
          savedScriptPath,
          pendingJsxPath: this.pendingJsxPath,
          runnerJsxPath: path.join(this.bridgeDir, "run_pending.jsx"),
          cepConnected: this.isCepConnected(),
          httpListening: this.httpListening,
          message: this.isCepConnected()
            ? `Timed out after ${effectiveTimeout}ms waiting for Premiere Pro CEP bridge response.`
            : "Premiere Pro Antigravity Edit Bridge is stopped or not open. Open Window -> Extensions -> Antigravity Edit Bridge in Premiere Pro and click Start Bridge."
        });
      }, effectiveTimeout);

      this.inFlight.set(id, { job, finish, timer, filePoll });
    });
  }

  #completeFromHttp(payload) {
    const id = payload && payload.id;
    if (!id || !this.inFlight.has(id)) return false;
    const entry = this.inFlight.get(id);
    let parsed = payload.parsed;
    if (!parsed && typeof payload.rawResult === "string") {
      try {
        parsed = JSON.parse(payload.rawResult);
      } catch {
        parsed = { raw: payload.rawResult };
      }
    }
    entry.finish({
      executed: true,
      via: "cep-http",
      id,
      savedScriptPath: entry.job.savedScriptPath,
      response: parsed ?? payload
    });
    return true;
  }

  #handleHttp(req, res) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const urlPath = (req.url || "/").split("?")[0];

    if (req.method === "GET" && urlPath === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, service: "antigravity-edit", pid: process.pid, status: this.getStatus() }));
      return;
    }

    if (req.method === "POST" && urlPath === "/shutdown") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, shuttingDownPid: process.pid }));
      setTimeout(() => {
        this.stop();
        process.exit(0);
      }, 50);
      return;
    }

    if (req.method === "GET" && urlPath === "/next") {
      this.lastHeartbeat = {
        ...(this.lastHeartbeat || {}),
        running: true,
        timestamp: Date.now()
      };
      if (this.queue.length === 0) {
        res.writeHead(204);
        res.end();
        return;
      }
      const nextJob = this.queue.shift();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          id: nextJob.id,
          toolName: nextJob.toolName,
          script: nextJob.script
        })
      );
      return;
    }

    if (req.method === "POST" && (urlPath === "/heartbeat" || urlPath === "/result")) {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
        if (body.length > 5 * 1024 * 1024) {
          req.destroy();
        }
      });
      req.on("end", () => {
        let data = {};
        try {
          data = body ? JSON.parse(body) : {};
        } catch {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
          return;
        }

        if (urlPath === "/heartbeat") {
          this.lastHeartbeat = {
            timestamp: Date.now(),
            running: data.running !== false,
            appVersion: data.appVersion || null,
            projectName: data.projectName || null,
            sequenceName: data.sequenceName || null
          };
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: true }));
          return;
        }

        const matched = this.#completeFromHttp(data);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, matched }));
      });
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "Not found" }));
  }
}
