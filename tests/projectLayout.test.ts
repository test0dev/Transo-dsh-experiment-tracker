import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { transform } from 'lightningcss'

test('project list, search and Gantt rows retain their grid after CSS bundling', () => {
  const filename = 'src/client/page.module.css'
  const { code, exports } = transform({
    filename,
    code: readFileSync(new URL('../' + filename, import.meta.url)),
    cssModules: true,
    minify: true,
  })
  const rules = code.toString().split('}')
  for (const key of ['columns', 'project', 'result', 'scale', 'ganttRow']) {
    const name = exports?.[key]?.name
    assert.ok(name, key)
    assert.ok(rules.some(rule => rule.includes('.' + name) && rule.includes('display:grid')), key)
  }
})
