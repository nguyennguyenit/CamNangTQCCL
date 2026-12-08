import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { staticModuleGraph } from "../src/lib/module-preload.ts";

const root = new URL("../", import.meta.url).pathname;

test("staticModuleGraph(js/app.js): app.js đứng đầu, gồm mọi import tĩnh trực tiếp, mọi file tồn tại, không trùng (#182)", async () => {
  const graph = staticModuleGraph("js/app.js", root);
  assert.equal(graph[0], "/js/app.js");
  assert.equal(new Set(graph).size, graph.length);
  for (const path of graph) assert.ok(existsSync(join(root, path)), path);
  const source = await readFile(join(root, "js/app.js"), "utf8");
  const direct = [...source.matchAll(/^import[^;]*?from\s*["'](\.\/[^"']+)["']/gmu)].map(([, spec]) => `/js/${spec.slice(2)}`);
  assert.ok(direct.length > 10);
  for (const path of direct) assert.ok(graph.includes(path), `thiếu import trực tiếp ${path}`);
  // Hai module con quan trọng mà issue nêu.
  for (const path of ["/js/team-filter-section.js", "/js/render.js", "/js/recommended-reference-state.js"]) assert.ok(graph.includes(path), path);
});

test("staticModuleGraph: import nhiều dòng, side-effect, re-export; bỏ import động và dòng chú thích; dừng khi file không tồn tại", async () => {
  const dir = await mkdtemp(join(tmpdir(), "module-graph-"));
  await mkdir(join(dir, "js/sub"), { recursive: true });
  const files = {
    "js/entry.js": [
      "// import nope from './comment-only.js';",
      "import {",
      "  a,",
      "  b as c,",
      "} from './a.js';",
      "import './side.js';",
      "import * as ns from \"./sub/ns.js\";",
      "export * from './reexport.js';",
      "export { x } from './sub/x.js';",
      "const lazy = () => import('./lazy.js');",
      "const text = `import fake from './fake.js'`;",
    ].join("\n"),
    "js/a.js": "import shared from './sub/x.js';\nexport const a = 1, b = 2;",
    "js/side.js": "",
    "js/sub/ns.js": "import '../a.js';",
    "js/reexport.js": "",
    "js/sub/x.js": "export const x = 1;",
    "js/lazy.js": "",
  };
  for (const [file, content] of Object.entries(files)) await writeFile(join(dir, file), content);
  assert.deepEqual(staticModuleGraph("js/entry.js", dir), [
    "/js/entry.js", "/js/a.js", "/js/side.js", "/js/sub/ns.js", "/js/reexport.js", "/js/sub/x.js",
  ]);
  await writeFile(join(dir, "js/side.js"), "import './missing.js';");
  assert.throws(() => staticModuleGraph("js/entry.js", dir), /missing\.js/u);
  await writeFile(join(dir, "js/side.js"), "import '../../outside.js';");
  assert.throws(() => staticModuleGraph("js/entry.js", dir), /không trỏ tới file trong js\//u);
});
