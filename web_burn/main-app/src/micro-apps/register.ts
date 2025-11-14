import { registerMicroApps, start } from 'qiankun'

// 微应用配置
const microApps = [
  {
    name: 'serial-burn',
    entry: '//localhost:5174',
    container: '#micro-container',
    activeRule: '/webserialburn/serial-burn',
    props: {
      routerBase: '/webserialburn/serial-burn'
    }
  },
  {
    name: 'bluetooth-upgrade',
    entry: '//localhost:5175',
    container: '#micro-container',
    activeRule: '/webserialburn/bluetooth-upgrade',
    props: {
      routerBase: '/webserialburn/bluetooth-upgrade'
    }
  },
  {
    name: 'programmer-config',
    entry: '//localhost:5176',
    container: '#micro-container',
    activeRule: '/webserialburn/programmer-config',
    props: {
      routerBase: '/webserialburn/programmer-config'
    }
  }
]

// 注册微应用
registerMicroApps(microApps, {
  beforeLoad: (app) => {
    console.log('加载微应用:', app.name)
  },
  beforeMount: (app) => {
    console.log('挂载微应用:', app.name)
  },
  afterMount: (app) => {
    console.log('挂载完成:', app.name)
  },
  beforeUnmount: (app) => {
    console.log('卸载微应用:', app.name)
  },
  afterUnmount: (app) => {
    console.log('卸载完成:', app.name)
  }
})

// 启动qiankun
start({
  sandbox: {
    experimentalStyleIsolation: true, // 样式隔离
    strictStyleIsolation: false
  },
  prefetch: true, // 预加载
  singular: false // 允许多个微应用同时存在
})

export { microApps }