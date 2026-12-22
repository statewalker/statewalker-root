import { createRequire } from 'node:module'
const root = '/home/user/cloudflare/cloudflare-os/packages/workshop-frontend-experimental/'
const r = createRequire(root + 'package.json')
const imp = async (n) => { const m = await import(r.resolve(n)); return m.default ?? m }
const react = await imp('@vitejs/plugin-react'), tw = await imp('@tailwindcss/vite'), paths = await imp('vite-tsconfig-paths')
export default {
  root, configFile: false, publicDir: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'api', enforce: 'pre', transform(code, id) { if (id.endsWith('/rpc/Connection.ts')) return code.replace(/export const defaultApiUrl = \(\) =>\s*`[^\n]*`/, 'export const defaultApiUrl = () => (globalThis as any).CFOS_API as string') } }, react(), tw(), paths()],
  build: { outDir: '/tmp/probe/lib', emptyOutDir: true, minify: true, cssCodeSplit: false,
    lib: { entry: root + 'src/fragmentProbe.tsx', formats: ['es'], fileName: 'cfos' },
    rollupOptions: { external: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime'] } },
}
