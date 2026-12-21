import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, dirname, relative, resolve as resolvePath } from 'node:path'
import { transform } from 'lightningcss'
import { defineConfig } from 'tsdown'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { name: string; dsh?: { client?: { external?: string[] } } }

const PLATFORM_MODULES = [
  'react', 'react/jsx-runtime', 'react-dom', 'react-dom/client', '@deepseek-ai/cordis',
  'zod', '@tanstack/react-virtual',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-dockkit',
  '@deepseek-ai/dsh-client-connection',
  '@deepseek-ai/dsh-client-ui-sidebar-right',
  '@deepseek-ai/dsh-client-ui-theme',
]

const isPlatform = (specifier: string): boolean => PLATFORM_MODULES.includes(specifier)

const CSS_VIRTUAL_PREFIX = '\0tracker-css:'
const CSS_VIRTUAL_SUFFIX = '.mjs'

function styleInjectionModule(fileId: string, css: string, classMap: Record<string, string>): string {
  return [
    `const css = ${JSON.stringify(css)};`,
    `const tagId = ${JSON.stringify(`${pkg.name}/${basename(fileId)}`)};`,
    "if (typeof document !== 'undefined') {",
    "  const tag = document.querySelector('style[data-plugin-css=' + JSON.stringify(tagId) + ']') ?? document.createElement('style');",
    `  tag.dataset.plugin = ${JSON.stringify(pkg.name)};`,
    '  tag.dataset.pluginCss = tagId;',
    '  tag.textContent = css;',
    '  if (!tag.isConnected) document.head.appendChild(tag);',
    '}',
    `export default ${JSON.stringify(classMap)};`,
  ].join('\n')
}

const cssModulesPlugin = {
  name: 'tracker-css-modules',
  resolveId(source: string, importer: string | undefined) {
    if (!source.endsWith('.module.css')) return null
    const abs = importer === undefined ? source : resolvePath(dirname(importer), source)
    return CSS_VIRTUAL_PREFIX + relative(process.cwd(), abs) + CSS_VIRTUAL_SUFFIX
  },
  async load(this: { addWatchFile(file: string): void }, id: string) {
    if (!id.startsWith(CSS_VIRTUAL_PREFIX)) return null
    const fileId = id.slice(CSS_VIRTUAL_PREFIX.length, -CSS_VIRTUAL_SUFFIX.length)
    this.addWatchFile(fileId)
    const { code, exports: cssExports } = transform({
      filename: fileId,
      code: await readFile(fileId),
      cssModules: { pattern: 'tracker_[hash]_[local]' },
      minify: true,
    })
    const classMap: Record<string, string> = {}
    for (const [local, exp] of Object.entries(cssExports ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))) classMap[local] = exp.name
    return styleInjectionModule(fileId, code.toString(), classMap)
  },
}

const purityGate = {
  name: 'tracker-client-purity',
  resolveId(source: string) {
    if (!source.startsWith('@deepseek-ai/')) return null
    if (isPlatform(source)) return null
    throw new Error(`client bundle purity: "${source}" is not a platform module; use ctx services or props instead`)
  },
}

export default defineConfig([
  {
    name: `${pkg.name}/host`,
    entry: { index: 'src/host/index.js' },
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    target: 'es2024',
    fixedExtension: false,
    dts: false,
    clean: false,
    sourcemap: false,
    deps: {
      neverBundle: [/^@deepseek-ai\/cordis(?:\/|$)/, /^zod(?:\/|$)/],
    },
  },
  {
    name: `${pkg.name}/client`,
    entry: { client: 'src/client/index.tsx' },
    outDir: 'lib',
    format: 'cjs',
    platform: 'browser',
    loader: { '.png': 'dataurl' },
    target: 'es2024',
    fixedExtension: false,
    dts: false,
    clean: false,
    sourcemap: false,
    deps: {
      neverBundle: isPlatform,
      alwaysBundle: (specifier: string) => !isPlatform(specifier),
    },
    define: {
      'process.env': '{}',
      'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production'),
    },
    plugins: [purityGate, cssModulesPlugin],
    outputOptions: {
      entryFileNames: 'client.js',
      banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(pkg.name)}, factory: (require) => {`,
      intro: 'var module = { exports: {} }; var exports = module.exports;',
      footer: 'return module.exports; } });',
    },
  },
])
