import { existsSync } from 'node:fs'
import { build } from '/workspace/frontend/node_modules/esbuild/lib/main.js'

const SRC = '/workspace/frontend/src'

function resolveTs(base) {
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.mjs`, `${base}.js`, `${base}/index.ts`]
  return candidates.find((candidate) => existsSync(candidate))
}

await build({
  entryPoints: ['/workspace/verify/logic/run.ts'],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  outfile: '/workspace/verify/logic/test-bundle.mjs',
  logLevel: 'warning',
  plugins: [
    {
      name: 'at-alias',
      setup(build) {
        build.onResolve({ filter: /^@\// }, (args) => {
          const resolved = resolveTs(`${SRC}/${args.path.slice(2)}`)
          if (!resolved) throw new Error(`cannot resolve alias ${args.path}`)
          return { path: resolved }
        })
      },
    },
  ],
})
console.log('bundled -> test-bundle.mjs')
