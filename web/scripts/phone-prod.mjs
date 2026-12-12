// Production build behind a small HTTPS proxy, for testing on a phone at real speed (`next dev` compiles
// every page on first visit and never prefetches, so it feels slower than the app is).
// Started by scripts/dev-phone.sh prod: node scripts/phone-prod.mjs <port> <key.pem> <cert.pem>
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";

const [port, keyFile, certFile] = process.argv.slice(2);
const inner = Number(port) + 1000;

const next = spawn("npx", ["next", "start", "-H", "127.0.0.1", "-p", String(inner)], { stdio: "inherit" });
const stop = () => {
  next.kill("SIGTERM");
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
next.on("exit", (code) => process.exit(code ?? 1));

https
  .createServer({ key: readFileSync(keyFile), cert: readFileSync(certFile) }, (req, res) => {
    const upstream = http.request(
      {
        host: "127.0.0.1",
        port: inner,
        method: req.method,
        path: req.url,
        headers: { ...req.headers, "x-forwarded-proto": "https", "x-forwarded-host": req.headers.host ?? "" },
      },
      (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502);
      res.end("The app is still starting. Reload in a moment.");
    });
    req.pipe(upstream);
  })
  .listen(Number(port), "0.0.0.0");
