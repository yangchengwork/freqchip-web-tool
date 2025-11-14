import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import * as ElementPlusIconsVue from '@element-plus/icons-vue'
import App from './App.vue'
import router from './router'
import './styles/main.css'

let app: any

// 微应用生命周期 - 挂载
export async function mount(props: any) {
  const { container, routerBase } = props

  app = createApp(App)

  // 注册 Element Plus 图标
  for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
    app.component(key, component)
  }

  app.use(createPinia())
  app.use(router)
  app.use(ElementPlus)

  // 配置路由基础路径
  router.beforeEach((to, from, next) => {
    if (!to.path.startsWith(routerBase)) {
      next({
        ...to,
        path: `${routerBase}${to.path}`
      })
    } else {
      next()
    }
  })

  app.mount(container ? container.querySelector('#app') : '#app')
}

// 微应用生命周期 - 卸载
export async function unmount() {
  app?.unmount()
  app = null
}

// 独立运行时的挂载
if (!window.__POWERED_BY_QIANKUN__) {
  mount({
    container: null,
    routerBase: '/'
  })
}