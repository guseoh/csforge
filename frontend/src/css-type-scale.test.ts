import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const srcRoot = new URL('.', import.meta.url)

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return cssFiles(path)
    return name.endsWith('.css') ? [path] : []
  })
}

describe('CSS type scale', () => {
  it('uses the type scale tokens instead of literal font sizes below 12px', () => {
    const offenders: string[] = []
    for (const file of cssFiles(srcRoot.pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
      readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, index) => {
        if (line.trimStart().startsWith('--')) return
        for (const match of line.matchAll(/font-size:\s*([0-9]*\.?[0-9]+)(rem|px)\b/g)) {
          const px = match[2] === 'rem' ? Number(match[1]) * 15 : Number(match[1])
          if (px < 12) offenders.push(`${file}:${index + 1} ${match[0]}`)
        }
      })
    }
    expect(offenders).toEqual([])
  })
})
