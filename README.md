# NodeBB Plugin Cap CAPTCHA

使用 [Cap](https://trycap.dev/guide/widget.html) 保护 NodeBB 的本地登录和注册：浏览器完成挑战，NodeBB 在认证或创建账号前验证一次性 token。TypeScript 源码，Rolldown 构建，服务端与浏览器业务模块使用 ESM。

## 功能

- 登录、注册可独立启用，默认均关闭；资源默认由插件本地提供。
- 通过 NodeBB 的表单扩展点插入 widget，支持首屏及 ajaxify 页面切换，无须修改主题模板。
- `filter:login.check` / `filter:register.check` 调用 Cap `siteverify`；缺失、无效、过期、已消费的 token 均不放行。
- 验真请求五秒超时、不跟随重定向、不重试；只有成功 HTTP 响应且 `success === true` 才继续认证。网络错误、异常响应或配置缺失均拒绝放行。
- token 随 `jquery-form` 提交，通过验真后从用户数据中移除；浏览器在请求结束后重置 widget。
- ACP 配置页面，支持本地、固定版本 jsDelivr、自定义资源 URL。
- Bootstrap 明暗主题适配、中英文插件提示，Cap 跟随页面语言。

## 环境与安装

- NodeBB 4.14.x，Node.js 22.12+，需要 NodeBB 支持的 `nodebb.require` 宿主接口及同步加载 ESM 的能力。
- 主题保留 `loginFormEntry`、`regFormEntry` 和原生登录注册表单。
- 已部署的 [capd](https://trycap.dev/guide/capd/) 或兼容其 `siteverify` 协议的 Cap 服务。

在插件目录：

```sh
pnpm install
pnpm build
```

在 NodeBB 目录安装本地插件，然后在 ACP 启用 **Cap CAPTCHA**，重建资源并重启：

```sh
npm install @tasaed/nodebb-plugin-cap-captcha
```

## ACP 配置

进入 **ACP → 插件 → Cap CAPTCHA**（`/admin/plugins/cap-captcha`）：

1. 填写 **站点端点**，如 `https://cap.example.com/YOUR_SITE_KEY/`。
2. 填写该 site key 对应的 **secret**，不是 Cap 管理员密钥。
3. 按需启用登录、注册验证，选择资源来源并保存。

站点端点可以是 HTTP(S) 绝对地址或同源根路径，例如 `/cap/YOUR_SITE_KEY/`。末尾 `/` 会自动补齐；不允许凭据、查询参数或片段。论坛位于子目录时，根路径仍相对于域名根目录。服务端以 NodeBB 配置的 `url` 解析同源路径，不信任请求的 Host 头。

保存后新的认证请求读取更新后的配置；已经打开的登录、注册页面应完整刷新，尤其是更换资源来源后。

### 密钥与访问控制

- 插件的 ACP 页面和保存响应不返回已保存的 secret，只返回“已配置”状态。公共登录注册页面不包含 secret。
- 密钥输入框留空表示保留原值，填写新值表示替换。只有关闭两项验证、将输入框留空并勾选清除，才能删除已有密钥。
- 页面和保存接口要求 NodeBB ACP 权限；保存还要求有效 CSRF token。插件使用独立保存接口，避免 NodeBB 通用设置保存接口把 secret 写入设置变更事件。
- 配置保存在 NodeBB 数据库的 `cap-captcha` 设置中。secret 与其他设置一起存储，**未额外加密**；应保护数据库、备份和管理员权限。
- 登录验证启用前应确认 Cap 服务可用。服务不可用时不会自动跳过验证；如因此无法登录，可由服务器管理员暂时停用插件恢复访问。

## 资源来源 / CDN

| 模式         | 加载方式                                                                                  |
| ------------ | ----------------------------------------------------------------------------------------- |
| 本地（默认） | 从插件的 `/plugins/@tasaed/nodebb-plugin-cap-captcha/esm/` 提供 widget、两种 WASM 和 pako |
| jsDelivr     | 从 jsDelivr 加载资源，版本与 `package.json` 中锁定的 Cap / WASM / pako 版本一致           |
| 自定义       | 分别填写 widget ESM、Cap WASM、HashWX WASM、pako 脚本的 URL                               |

CDN 只影响静态资源，**不改变 Cap API endpoint 或服务端验真地址**。插件的轻量集成代码仍由 NodeBB 提供。

自定义模式的四个地址都必须填写，支持 HTTP(S) 绝对地址或同源根路径。例如，将 `build/public` 完整部署到自有资源服务器后：

```text
Widget: https://static.example.com/cap/widget.js
Cap WASM: https://static.example.com/cap/cap_wasm_bg.wasm
HashWX WASM: https://static.example.com/cap/hashwx.wasm
Pako: https://static.example.com/cap/pako_inflate.min.js
```

- widget 必须为可动态导入的 **ES module**。可使用本插件的 `widget.js` 构建产物，或 jsDelivr 的 `cap-widget@版本/+esm` 地址。不要使用含匿名 AMD 定义的原始 `cap.min.js`，以免与 NodeBB 的模块加载器冲突。
- 自托管时应上传整个 `build/public`，包括构建生成的分块；服务器需提供正确 MIME 类型和跨域 CORS。
- 只使用可信的资源服务器。自定义 widget 与页面代码具有相同权限；CDN 故障不会静默切换来源或绕过验证。
- jsDelivr 在部分地区可能不可用；需要稳定同源访问时保留默认本地模式。

## 开发与验证

```sh
pnpm dev
pnpm build      # 构建并检查服务端、回归测试及浏览器 TypeScript
pnpm typecheck
pnpm test       # 隔离的服务端安全与设置回归测试
pnpm lint
pnpm pack       # prepack 自动构建
```

## License

MIT © TASA-Ed Studio。Cap widget / WASM 使用 Apache-2.0，pako 使用 MIT / Zlib；各依赖保留其原有许可证。
