// The bundle experiment of ../core-package-merge.md (statewalker-root#854): what a fragment's
// bundle costs when the environment-neutral core packages are reached through one merged `.`
// entry, against today's separate packages; and which packages fill the template's Worker and page.
//
// Usage, in a built statewalker-platform checkout (pnpm install && pnpm run build):
//
//   node bundle-experiment.mjs <statewalker-platform folder>
//
// It writes its entries into <folder>/apps/template/.exp (so they resolve the template's
// dependencies), bundles each with the Rolldown the platform's devkit uses (minified, browser
// platform, `cloudflare:` and `node:` external), prints the sizes, and removes the folder.
// Read at statewalker-platform main 6f1e40a.

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const platform = resolve(process.argv[2] ?? ".");
const { rolldown } = await import(
  join(platform, "packages/devkit.app-shell.node/node_modules/rolldown/dist/index.mjs")
);
const template = join(platform, "apps/template");
const exp = join(template, ".exp");
mkdirSync(exp, { recursive: true });

// A merged `@statewalker/core` with one `.` entry: today's four environment-neutral packages
// re-exported together. core.edge is not a dependency of the template, hence its path.
const files = {
  "merged.ts": `export * from "@statewalker/core.kernel";
export * from "@statewalker/core.kernel/a2ui";
export * from "@statewalker/core.access";
export * from "@statewalker/core.app-runtime";
export * from "${join(platform, "packages/core.edge/dist/index.js")}";
`,
  // what a fragment's api.ts takes: a token
  "api-separate.ts": `import { commandToken } from "@statewalker/core.kernel";
export const X = commandToken("org.example.x/run");
`,
  "api-merged.ts": `import { commandToken } from "./merged.ts";
export const X = commandToken("org.example.x/run");
`,
  // a small fragment: defineFragment, a view type, three A2UI builders
  "fragment-separate.ts": `import { commandToken, defineFragment, viewType } from "@statewalker/core.kernel";
import { act, column, text } from "@statewalker/core.kernel/a2ui";
export default defineFragment({ id: "org.example.x", version: "1.0.0", title: "X",
  contributes: () => [viewType({ type: "x", data: ["a"], components: () => [column("root", ["t"]), text("t", "hi"), ...act("b", "B", "close")] })] });
export const T = commandToken("org.example.x/run");
`,
  "fragment-merged.ts": `import { act, column, commandToken, defineFragment, text, viewType } from "./merged.ts";
export default defineFragment({ id: "org.example.x", version: "1.0.0", title: "X",
  contributes: () => [viewType({ type: "x", data: ["a"], components: () => [column("root", ["t"]), text("t", "hi"), ...act("b", "B", "close")] })] });
export const T = commandToken("org.example.x/run");
`,
  // a route helper, as core.page.browser imports it today (the root) and from ./page
  "route-root.ts": `export { apiPath } from "@statewalker/core.app-runtime";\n`,
  "route-page.ts": `export { apiPath } from "@statewalker/core.app-runtime/page";\n`,
};
for (const [name, text] of Object.entries(files)) writeFileSync(join(exp, name), text);

async function build(input, sideEffectFree = false) {
  const b = await rolldown({
    input,
    platform: "browser",
    logLevel: "silent",
    external: [/^cloudflare:/, /^node:/],
    treeshake: sideEffectFree ? { moduleSideEffects: false } : undefined,
    transform: {
      jsx: { runtime: "automatic" },
      define: { "process.env.NODE_ENV": '"production"' },
    },
  });
  const { output } = await b.generate({ format: "esm", minify: true, codeSplitting: false });
  await b.close();
  return output[0];
}

try {
  console.log("entry                 min B   gzip B   (every module side-effect free: min B)");
  for (const name of Object.keys(files).filter((f) => f !== "merged.ts")) {
    const { code } = await build(join(exp, name));
    const free = await build(join(exp, name), true);
    console.log(
      name.padEnd(20),
      String(code.length).padStart(7),
      String(gzipSync(code).length).padStart(8),
      String(free.code.length).padStart(10),
    );
  }

  // which packages fill the template's Worker and its page (rendered bytes per module, summed)
  for (const entry of ["src/hosts/entry-workerd.ts", "web/main.tsx"]) {
    const chunk = await build(join(template, entry));
    const by = {};
    for (const [id, m] of Object.entries(chunk.modules)) {
      const key =
        id.match(/packages(?:-react)?\/((?:core|devkit)[^/]*|ui\.view\.shadcn)\//)?.[1] ??
        id
          .match(/node_modules\/(@[^/]+\/[^/]+|[^@/][^/]*)\//g)
          ?.pop()
          ?.replace(/node_modules\/|\/$/g, "") ??
        id.match(/fragments\/([^/]+)\//)?.[1] ??
        "app";
      by[key] = (by[key] ?? 0) + m.renderedLength;
    }
    const total = Object.values(by).reduce((a, b) => a + b, 0);
    console.log(`\n${entry}: ${chunk.code.length} B minified, ${total} B rendered`);
    for (const [key, n] of Object.entries(by).sort((a, b) => b[1] - a[1]))
      if (n / total > 0.005 || /^(core|ui)\./.test(key))
        console.log(String(n).padStart(9), `${((100 * n) / total).toFixed(1)}%`.padStart(6), key);
  }
} finally {
  rmSync(exp, { recursive: true, force: true });
}
