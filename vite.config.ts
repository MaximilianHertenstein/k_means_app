import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

// Relative Asset-Pfade im Produktionsbuild, damit die App sowohl unter
// https://<user>.github.io/<repo>/ als auch unter einer eigenen Domain läuft.
export default defineConfig(({ command }) => ({
  plugins: [svelte()],
  base: command === 'build' ? './' : '/',
}))
