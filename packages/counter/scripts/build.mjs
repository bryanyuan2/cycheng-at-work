import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

/** The function as Lambda runs it: CloudFormation stores inline code as a CommonJS `index.js`. */
export function functionCode() {
  return ts.transpileModule(read("../src/index.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 },
  }).outputText;
}

/** `template.json` with the function's code filled in. */
export function buildTemplate() {
  const template = JSON.parse(read("../template.json"));
  template.Resources.Function.Properties.Code.ZipFile = functionCode();
  return template;
}
