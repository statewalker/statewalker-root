import libs from "./libs.json";
export { libs };
export const files = {
  "/w/tsconfig.json": JSON.stringify({ compilerOptions: { target: "es2022", lib: ["es2022","dom"], module: "esnext", moduleResolution: "bundler", strict: true, allowImportingTsExtensions: true, noEmit: true, types: [] }, include: ["**/*"] }),
  "/w/util.ts": "/** Adds two numbers. */\nexport function add(a: number, b: number): number { return a + b; }\nexport interface User { name: string; age: number }\n",
  "/w/main.ts": "",
};
