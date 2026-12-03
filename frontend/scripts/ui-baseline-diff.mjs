// Compares two ui-baseline-visual-qa.mjs output folders and writes a pixel diff for every screenshot pair.
// Usage: node scripts/ui-baseline-diff.mjs <base-dir> <head-dir> <out-dir>
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const [baseDir, headDir, outDir] = process.argv.slice(2).map((path) => resolve(path))
mkdirSync(outDir, { recursive: true })
const rows = []
for (const name of readdirSync(headDir).filter((file) => file.endsWith('.png')).sort()) {
  const basePath = resolve(baseDir, name)
  if (!existsSync(basePath)) { rows.push({ name, status: 'NEW', changedPixels: null }); continue }
  const base = PNG.sync.read(readFileSync(basePath))
  const head = PNG.sync.read(readFileSync(resolve(headDir, name)))
  const width = Math.max(base.width, head.width)
  const height = Math.max(base.height, head.height)
  const pad = (image) => {
    const padded = new PNG({ width, height })
    PNG.bitblt(image, padded, 0, 0, image.width, image.height, 0, 0)
    return padded
  }
  const diff = new PNG({ width, height })
  const changedPixels = pixelmatch(pad(base).data, pad(head).data, diff.data, width, height, { threshold: 0.1 })
  const ratio = changedPixels / (width * height)
  if (changedPixels > 0) writeFileSync(resolve(outDir, name), PNG.sync.write(diff))
  rows.push({ name, status: changedPixels === 0 ? 'SAME' : 'CHANGED', changedPixels, changedRatio: Number(ratio.toFixed(4)),
    baseHeight: base.height, headHeight: head.height })
}
writeFileSync(resolve(outDir, 'summary.json'), JSON.stringify(rows, null, 2))
const markdown = ['| screenshot | status | changed | height (base → head) |', '|---|---|---:|---|',
  ...rows.map((row) => `| ${row.name} | ${row.status} | ${row.changedRatio ?? '-'} | ${row.baseHeight ?? '-'} → ${row.headHeight ?? '-'} |`)].join('\n')
writeFileSync(resolve(outDir, 'summary.md'), markdown + '\n')
console.log(markdown)
