import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The CI run number identifies a web build; OTA updates compare it (src/update/ota.ts).
const build = Number(process.env.GITHUB_RUN_NUMBER ?? 0)

export default defineConfig({
  base: './',
  plugins: [react()],
  define: {
    __BUILD__: JSON.stringify(build),
    __BUILT_AT__: JSON.stringify(new Date().toISOString()),
  },
})
