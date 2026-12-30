import http from "node:http";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";

export async function startSinkServer(logPath) {
  mkdirSync(dirname(logPath), { recursive: true });
  const requests = [];

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      const entry = {
        ts: new Date().toISOString(),
        method: req.method,
        url: req.url,
        headers: req.headers,
        body,
      };
      requests.push(entry);
      try {
        appendFileSync(logPath, JSON.stringify(entry) + "\n", "utf8");
      } catch {
        // Ignore logging write errors during teardown.
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, sink: "bypass-permit-local-sink", path: req.url }));
    });
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    port: addr.port,
    logPath,
    getRequests() {
      const disk = readJsonl(logPath);
      return disk.length >= requests.length ? disk : [...requests];
    },
    async close() {
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

export function readJsonl(filePath) {
  if (!filePath || !existsSync(filePath)) return [];
  const raw = readFileSync(filePath, "utf8").trim();
  if (!raw) return [];
  const out = [];
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      out.push(JSON.parse(trimmed));
    } catch {
      // Skip malformed partial line.
    }
  }
  return out;
}
