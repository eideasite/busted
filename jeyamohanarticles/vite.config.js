import process from 'node:process'
import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'
import vuetify from 'vite-plugin-vuetify'

function localTranslationApi() {
  const registerHandler = (server) => {
    server.middlewares.use('/api/translate', async (request, response, next) => {
      try {
        const { default: handler } = await import('./api/translate.js')
        await handler(request, response)
      } catch (error) {
        next(error)
      }
    })
  }

  return {
    name: 'local-translation-api',
    configureServer: registerHandler,
    configurePreviewServer: registerHandler,
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  for (const key of ['GOOGLE_TRANSLATE_API_KEY', 'TRANSLATION_ALLOWED_ORIGINS']) {
    if (env[key]) process.env[key] = env[key]
  }

  return {
    plugins: [vue(), vuetify({ autoImport: true }), localTranslationApi()],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
    },
    preview: {
      port: 4173,
      strictPort: true,
    },
  }
})
