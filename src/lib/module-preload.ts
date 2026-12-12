/**
 * Đồ thị import tĩnh của một module trình duyệt trong `js/` (#182): trang nạp `<script type="module" src="/js/app.js">` ở
 * cuối HTML (trang mục nặng vài trăm KB), nên không có gợi ý thì trình duyệt chỉ thấy các module con sau khi tải và phân
 * tích xong module cha, và tải từng tầng nối tiếp nhau. Mọi module trong bao đóng import TĨNH đều phải tải xong trước khi
 * `app.js` chạy, nên phát `<link rel="modulepreload">` cho cả bao đóng không tải thừa file nào. Import động (`import()`)
 * không nằm trong bao đóng: chúng chỉ tải khi cần.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

/** `import x from './a.js'`, `import {a, b as c} from "./a.js"`, `import * as m from './a.js'`, `import './a.js'`. */
const STATIC_IMPORT = /^[ \t]*import\s*(?:[\w$*\s{},]+?\s*from\s*)?['"](\.{1,2}\/[^'"\n]+)['"]/gmu;
/** `export * from './a.js'`, `export * as m from './a.js'`, `export {a, b} from './a.js'`. */
const STATIC_REEXPORT = /^[ \t]*export\s*(?:\*(?:\s*as\s+[\w$]+)?|\{[^}]*\})\s*from\s*['"](\.{1,2}\/[^'"\n]+)['"]/gmu;

/**
 * Đường dẫn site (`/js/x.js`) của mọi module trong bao đóng import tĩnh của `entry` (gồm cả `entry`, đứng đầu), theo thứ tự
 * duyệt theo tầng: module gần gốc trước. Dừng build nếu một import trỏ tới file không tồn tại hoặc ra ngoài `js/`.
 * @param entry đường dẫn tương đối từ gốc repo, ví dụ `js/app.js`
 * @param root gốc repo (mặc định thư mục chạy build)
 */
export function staticModuleGraph(entry: string, root: string = process.cwd()): string[] {
  const order: string[] = [];
  const seen = new Set<string>();
  let layer = [posix.normalize(entry)];
  while (layer.length) {
    const next: string[] = [];
    for (const file of layer) {
      if (seen.has(file)) continue;
      seen.add(file);
      order.push(file);
      const source = readFileSync(join(root, file), 'utf8');
      for (const pattern of [STATIC_IMPORT, STATIC_REEXPORT]) {
        for (const [, specifier] of source.matchAll(pattern)) {
          const target = posix.normalize(posix.join(posix.dirname(file), specifier));
          if (!target.startsWith('js/') || !existsSync(join(root, target))) {
            throw new Error(`${file}: import tĩnh '${specifier}' không trỏ tới file trong js/ (${target})`);
          }
          if (!seen.has(target)) next.push(target);
        }
      }
    }
    layer = next;
  }
  return order.map((file) => `/${file}`);
}

/** Đã tính một lần cho mỗi entry trong một lần build (hàng nghìn trang dùng chung `app.js`). */
const cache = new Map<string, string[]>();

/** `staticModuleGraph` có cache theo entry; dùng trong component Astro. */
export function modulePreloadPaths(entry: string): string[] {
  let paths = cache.get(entry);
  if (!paths) {
    paths = staticModuleGraph(entry);
    cache.set(entry, paths);
  }
  return paths;
}

