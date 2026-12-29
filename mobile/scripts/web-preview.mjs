// Testing only: the app in a browser, against the test database. Serves the app and the order
// app's own test server (npm run test:dev there, port 3100) from one address, because the
// server rightly answers no other site.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import http from "node:http";
import { fileURLToPath } from "node:url";

const PORT = 8090;
const METRO = 8091;
const API = 3100;
const env = Object.fromEntries(
  readFileSync(new URL("../../.env.test.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .map((l) => /^([A-Z_0-9]+)=(.*)$/.exec(l))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^"(.*)"$/, "$1")]),
);
const url = env.NEXT_PUBLIC_SUPABASE_URL;
if (!url || url.includes("rwiniskoapgdazevxckc")) throw new Error("This may only run against the test database.");

const metro = spawn(process.execPath, ["node_modules/expo/bin/cli", "start", "--web", "--port", String(METRO)], {
  cwd: fileURLToPath(new URL("..", import.meta.url)),
  stdio: "inherit",
  env: {
    ...process.env,
    BROWSER: "none",
    EXPO_NO_TELEMETRY: "1",
    EXPO_OFFLINE: "1",
    EXPO_PUBLIC_SUPABASE_URL: url,
    EXPO_PUBLIC_SUPABASE_KEY: env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    EXPO_PUBLIC_API_URL: `http://localhost:${PORT}`,
  },
});
metro.on("exit", (code) => process.exit(code ?? 1));

const portFor = (path) => (path.startsWith("/api/") ? API : METRO);
const server = http.createServer((req, res) => {
  const to = http.request({ host: "localhost", port: portFor(req.url), path: req.url, method: req.method, headers: req.headers }, (from) => {
    res.writeHead(from.statusCode, from.headers);
    from.pipe(res);
  });
  to.on("error", () => res.writeHead(502).end());
  req.pipe(to);
});
server.on("upgrade", (req, socket, head) => {
  const to = http.request({ host: "localhost", port: METRO, path: req.url, headers: req.headers });
  to.on("upgrade", (from, up) => {
    socket.write(`HTTP/1.1 101 Switching Protocols\r\n${Object.entries(from.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n")}\r\n\r\n`);
    if (head.length) up.write(head);
    up.pipe(socket).pipe(up);
  });
  to.on("error", () => socket.destroy());
  to.end();
});
server.listen(PORT, () => console.log(`App preview: http://localhost:${PORT}`));
process.on("SIGTERM", () => metro.kill());
