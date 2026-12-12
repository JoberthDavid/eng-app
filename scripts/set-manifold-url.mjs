// Build de produção (Cloudflare Pages): grava em src/environments/environment.ts
// o endereço do manifold-api vindo da variável MANIFOLD_API_URL.
//
//   MANIFOLD_API_URL=https://manifold-api-production.up.railway.app npm run build:cloudflare
//
// Sem a variável, usa o que já está no environment.ts. Em qualquer caso,
// recusa o build se o endereço não for https (um build de produção
// apontando para 127.0.0.1 só funcionaria na máquina de quem o fez).

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(new URL("../src/environments/environment.ts", import.meta.url));
const pattern = /manifoldApiUrl:\s*'([^']*)'/;

let source = readFileSync(file, "utf8");
const current = source.match(pattern)?.[1];
if (current === undefined) {
  console.error(`manifoldApiUrl não encontrado em ${file}.`);
  process.exit(1);
}

const wanted = (process.env.MANIFOLD_API_URL ?? current).trim().replace(/\/+$/, "");
if (!/^https:\/\/[^/\s']+$/.test(wanted)) {
  console.error(
    `Endereço do manifold-api inválido para produção: "${wanted}".\n` +
      "Defina MANIFOLD_API_URL (https://..., sem caminho nem barra no fim) " +
      "nas variáveis de build do Cloudflare Pages, ou grave-o em src/environments/environment.ts.",
  );
  process.exit(1);
}

if (wanted !== current) {
  source = source.replace(pattern, `manifoldApiUrl: '${wanted}'`);
  writeFileSync(file, source);
}
console.log(`manifoldApiUrl de produção: ${wanted}`);
