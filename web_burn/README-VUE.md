# FreqChip Web烧录工具 - Vue3微前端架构

基于Vue3 + qiankun微前端框架的现代化芯片烧录解决方案，支持串口烧录、蓝牙升级和烧录器配置三大核心功能。

## 🚀 快速开始

### 环境要求

- Node.js >= 18.0.0
- npm >= 9.0.0
- 现代浏览器（Chrome 88+, Firefox 85+, Safari 14+）

### 开发环境启动

```bash
# 1. 克隆项目
git clone <repository-url>
cd web_burn

# 2. 安装依赖
npm run install:all

# 3. 启动开发服务器
node scripts/dev.js
```

### 访问地址

启动成功后，可通过以下地址访问：

- **主应用**: http://localhost:5173/webserialburn
- **烧录器配置**: http://localhost:5176
- **串口烧录**: http://localhost:5174
- **蓝牙升级**: http://localhost:5175

### 构建生产版本

```bash
# 构建所有应用
node scripts/build.js

# 或者使用npm脚本
npm run build
```

## 📁 项目结构

```
web_burn/
├── main-app/                    # 主应用（导航框架）
│   ├── src/
│   │   ├── components/         # 主应用组件
│   │   ├── views/              # 主应用页面
│   │   ├── micro-apps/         # 微应用注册管理
│   │   └── router/             # 主应用路由
│   ├── package.json
│   └── vite.config.ts
├── sub-apps/                    # 子应用目录
│   ├── serial-burn/            # 串口烧录模块
│   ├── bluetooth-upgrade/       # 蓝牙升级模块
│   └── programmer-config/       # 烧录器配置模块 ⭐
├── shared/                      # 共享资源
│   ├── components/             # 通用组件
│   ├── utils/                  # 工具函数
│   ├── types/                  # TypeScript类型定义
│   └── styles/                 # 全局样式
├── scripts/                     # 构建脚本
│   ├── dev.js                  # 开发环境启动脚本
│   └── build.js                # 生产环境构建脚本
├── server.js                    # 原有Node.js后端服务
└── package-vue.json            # Vue项目配置
```

## 🛠️ 技术栈

### 前端技术

- **Vue 3**: 采用Composition API
- **TypeScript**: 类型安全
- **Vite**: 现代化构建工具
- **qiankun**: 微前端框架
- **Element Plus**: UI组件库
- **Pinia**: 状态管理
- **Vue Router**: 路由管理

### 通信技术

- **Web Serial API**: 串口通信
- **Web Bluetooth API**: 蓝牙通信
- **WebSocket**: 实时通信
- **RESTful API**: 后端接口

## 📱 功能模块

### 🔧 烧录器配置（已完成）

- **批量烧录**: 支持8个设备槽位的批量操作
- **实时监控**: 烧录进度实时显示和状态更新
- **配置管理**: 灵活的烧录参数配置
- **生产日志**: 详细的操作日志和导出功能
- **设备检测**: 自动检测连接的设备

### 🔌 串口烧录（开发中）

- Web Serial API集成
- 多芯片型号支持
- 实时烧录进度显示
- 错误处理和重试机制

### 📶 蓝牙升级（规划中）

- Web Bluetooth API集成
- 设备发现和配对界面
- 固件升级传输逻辑
- 连接状态管理

## 🏗️ 架构设计

### 微前端架构

采用qiankun微前端框架，实现：

- **独立开发**: 每个子应用可独立开发和部署
- **技术栈统一**: 统一使用Vue3 + TypeScript技术栈
- **样式隔离**: 避免样式冲突
- **通信机制**: 主应用与子应用间的数据通信

### 组件设计

- **共享组件**: 在shared目录下维护通用组件
- **业务组件**: 各子应用维护自己的业务组件
- **UI一致性**: 统一使用Element Plus组件库

## 🎨 开发规范

### 代码规范

- **TypeScript**: 严格模式，完整的类型定义
- **Vue3**: 优先使用Composition API
- **ESLint**: 代码风格检查
- **Prettier**: 代码格式化

### Git规范

```bash
# 功能开发
git commit -m "feat: 添加串口烧录功能"

# 问题修复
git commit -m "fix: 修复设备检测问题"

# 文档更新
git commit -m "docs: 更新API文档"
```

### 文件命名

- **组件**: PascalCase（如 `StatusIndicator.vue`）
- **工具函数**: camelCase（如 `formatFileSize.ts`）
- **类型定义**: camelCase（如 `apiTypes.ts`）

## 🔧 开发指南

### 添加新的子应用

1. 在`sub-apps/`目录下创建新的应用目录
2. 配置vite.config.ts，设置独立的端口
3. 在主应用的`micro-apps/register.ts`中注册新应用
4. 更新主应用路由配置

### 共享组件使用

```typescript
// 导入共享组件
import StatusIndicator from '@/components/StatusIndicator.vue'
import { formatFileSize } from '@/utils'

// 在组件中使用
<StatusIndicator status="success" :text="'连接成功'" />
```

### API请求封装

```typescript
import { request } from '@/utils'

// 发起API请求
const data = await request('/api/status', {
  method: 'GET'
})
```

## 📦 部署指南

### 开发环境

```bash
# 启动开发服务器
node scripts/dev.js
```

### 生产环境

```bash
# 构建所有应用
node scripts/build.js

# 部署到Web服务器
# 将构建产物复制到对应的Web目录
```

### Nginx配置示例

```nginx
location /webserialburn {
    alias /var/www/web-burn/main-app/dist;
    try_files $uri $uri/ /webserialburn/index.html;
}

location /api {
    proxy_pass http://localhost:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
}
```

## 🐛 故障排查

### 常见问题

1. **端口冲突**: 修改vite.config.ts中的端口配置
2. **依赖安装失败**: 检查Node.js版本，清理node_modules后重新安装
3. **微应用加载失败**: 检查qiankun配置和网络连接
4. **样式冲突**: 确认CSS作用域和样式隔离配置

### 调试技巧

- 使用浏览器开发者工具查看网络请求
- 检查控制台错误信息
- 使用Vue DevTools调试组件状态
- 查看qiankun微应用加载状态

## 📈 性能优化

- **代码分割**: 使用动态导入实现懒加载
- **资源压缩**: Vite自动进行代码压缩和优化
- **缓存策略**: 合理设置浏览器缓存
- **CDN加速**: 静态资源使用CDN分发

## 🤝 贡献指南

1. Fork项目
2. 创建功能分支（`git checkout -b feature/AmazingFeature`）
3. 提交更改（`git commit -m 'feat: 添加某个功能'`）
4. 推送到分支（`git push origin feature/AmazingFeature`）
5. 创建Pull Request

## 📄 许可证

本项目采用MIT许可证 - 查看 [LICENSE](LICENSE) 文件了解详情。

## 📞 联系方式

- 项目维护者: [维护者姓名]
- 邮箱: [联系邮箱]
- 问题反馈: [GitHub Issues链接]

---

**注意**: 这是基于Vue3的微前端架构版本，与原有的静态HTML版本并存。在生产环境中，建议逐步迁移到新的架构。