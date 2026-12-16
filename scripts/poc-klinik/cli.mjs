#!/usr/bin/env node
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "../..");
process.chdir(root);
const require = createRequire(import.meta.url);
const outfile = join(root, "node_modules", ".cache", "poc-klinik", "cli-entry.mjs");

await require("esbuild").build({
  entryPoints: [join(root, "scripts", "poc-klinik", "cli-entry.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external",
  logLevel: "error",
});

const { main } = await import(pathToFileURL(outfile).href);
await main(process.argv.slice(2));
