// `npm start`: ng serve consumindo menos da máquina.
//
// - NG_BUILD_MAX_WORKERS=1: o build usa um núcleo em vez de quase todos;
// - --max-old-space-size=2048: o Node fica em cerca de 2 GB de RAM (suba
//   para 3072 se o build reclamar de memória);
// - --live-reload=false: o navegador não recarrega a cada salvamento (F5).
//
// Funciona igual no Windows, Linux e macOS, sem dependências. Opções extras
// passam para o ng serve: `npm start -- --port 4300`. Sem as limitações:
// `npm run start:full`.

import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ng = require.resolve("@angular/cli/bin/ng.js");

const env = {
  ...process.env,
  NG_BUILD_MAX_WORKERS: process.env.NG_BUILD_MAX_WORKERS ?? "1",
  NODE_OPTIONS: [process.env.NODE_OPTIONS, "--max-old-space-size=2048"].filter(Boolean).join(" "),
};

const child = spawn(process.execPath, [ng, "serve", "--live-reload=false", ...process.argv.slice(2)], {
  env,
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
