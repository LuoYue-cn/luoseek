# LuoSeek

LuoSeek 是可自行部署的多用户 AI 对话应用，支持 OpenAI 兼容接口。网页采用 React 和 TypeScript，服务端负责保存密钥、管理账号和转发流式回复。

- 在 `/install` 创建首位管理员，随后在 `/admin` 设置模型、站点名称、Logo 和用户额度。
- 为普通对话与深度思考分别配置模型和 `reasoning_effort`。下拉菜单里的自定义名称仅供展示。
- 支持 Tavily 和 Keenable 联网搜索，可指定优先级并配置失败回退。
- 支持 Markdown、代码高亮、LaTeX、文本附件、历史记录和深浅色主题。

界面参考 DeepSeek 网页版。本项目由社区独立维护，与 DeepSeek 官方无隶属关系。公开版使用项目自带主题和 Lucide 图标，不包含官网下载的脚本包、样式文件、字体或图标文件。

使用 Node.js 24 和 SQLite。前端构建产物放在 frontend/dist，由同一进程提供页面和 API。

## 本地运行

```sh
(cd frontend && npm ci && npm run build)
node server.mjs
```

首次访问自动跳转到 http://127.0.0.1:3000/install 。从控制台复制 Setup token，填写站点名称和管理员账号密码。成功后自动登录并进入 /admin 配置模型。只要保留数据库，/install 和 /api/setup 将持续返回 404，重启或升级不会重新开放安装。初始化之前重启会生成新码。默认关闭注册。

## 服务器部署

在项目根目录执行

```sh
docker compose up -d --build
docker compose logs luoseek
```

默认仅监听宿主机回环地址。公网使用时配置 HTTPS 反向代理至 127.0.0.1:3000，在项目 .env 写入 SECURE_COOKIE=1 并重新执行启动命令。Nginx 的 HTTPS server 内可使用以下配置。

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $http_host;
    proxy_buffering off;
    proxy_read_timeout 620s;
    client_max_body_size 8m;
}
```

管理页位于 /admin。填入可信的 OpenAI 兼容基础地址，例如 https://api.deepseek.com/v1 ，服务端会追加 /models 或 /chat/completions。测试按钮查询模型列表，部分供应商只支持对话，可手工填写模型名。更换地址需重新输入密钥。开启联网搜索时，服务端将本轮问题的前 400 个字符发送给已配置的 Tavily 或 Keenable，最多附带 5 条结果供模型参考。单次等待 10 秒，默认失败或无结果时尝试另一家，可关闭回退。搜索全部失败时会提示重试，不占用对话额度。旧版搜索模型配置不再使用。每次仅发送最近 contextLength 条消息。额度按成功开始的请求累计，Token 数仅统计上游 SSE 返回的 usage。

数据库包含明文供应商密钥及对话，限制数据库、日志和备份访问。备份前用 docker compose stop 停服，保存 luoseek_data 卷，再用 docker compose start 恢复。不要执行 docker compose down -v，除非要清空数据。

## 测试

`node --test test.mjs` 使用临时数据库和本机模拟模型服务，不需要真实 API 密钥。

可选浏览器联调需要 Python Playwright 和 WebKit。构建前端后运行 `python3 smoke.py`，使用临时数据库验证首次安装、后台保存、模拟对话和重启后的数据持久化。

新对话使用首句的前 15 个字作标题，不调用模型。只在开启深度思考时请求回答思路摘要，普通模式不展示或保存额外的思考内容。摘要由当前模型随正文生成，正文出现后自动折叠。模型未按格式输出时，界面直接显示可用回复。

## 数据与隐私

对话内容和文本附件会发送给管理员配置的模型服务。使用联网搜索前，请确认问题中不包含不希望提供给搜索供应商的内容。请勿将数据库、真实密钥、部署日志或聊天记录提交到仓库。

## 许可证

本项目的原创代码采用 [MIT 许可证](LICENSE)。第三方依赖保留各自的许可证。
