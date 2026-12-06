import { mkdirSync, writeFileSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
writeFileSync('dist/index.html', '<!DOCTYPE html><title>CSForge isolated cache experiment</title>')
