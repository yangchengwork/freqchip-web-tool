import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { initDB } from './db'
import { recoveryService } from './services'

async function bootstrap() {
  await initDB()
  await recoveryService.recoverInterruptedOperations()

  const app = createApp(App)
  app.use(createPinia())
  app.use(router)
  app.mount('#app')
}

bootstrap().catch(err => {
  console.error('[App] Failed to start:', err)
})
