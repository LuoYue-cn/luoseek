同源 JSON，错误 {error:string}，登录用 HttpOnly Cookie。所有写请求用 application/json，DELETE 可无 body。
GET /api/session → {setupRequired:boolean,user:null|{id,username,admin:boolean},settings:{siteName,welcome,logo,registration,models:string[],searchEnabled:boolean}}
POST /api/setup {username,password,setupToken,siteName} 首位管理员，初始化码看服务日志。POST /api/login 或 /api/register {username,password}，均返回 session。密码至少8位。POST /api/logout {}
GET /api/admin/config → settings 加 {model,reasoningModel,normalEffort,reasoningEffort,searchPriority,searchFallback,tavilyKeySet,keenableKeySet,baseUrl,apiKeySet:boolean,systemPrompt,temperature,maxTokens,contextLength}。PUT 同路径部分更新，apiKey、tavilyKey、keenableKey 留空保留，clearTavilyKey 或 clearKeenableKey 为 true 时删除对应密钥。POST /api/admin/test 同字段测试 → {models:string[]}
GET /api/admin/users → [{id,username,admin,disabled,requests,tokens,quota}]，PATCH /api/admin/users/:id {disabled,quota}，quota 为累计请求上限，0无限。
GET /api/chats → [{id,title,updatedAt}]，GET /api/chats/:id → {id,title,updatedAt,messages}，PUT /api/chats/:id {title,messages} 创建或覆盖，id 前端生成 UUID，messages 为任意 JSON 数组，PATCH 同路径 {title} 只更新标题，DELETE 同路径。
POST /api/chat {messages:[{role,content}],searchQuery?:string,reasoning?:boolean,search?:boolean} 返回 OpenAI chat completions SSE 流。搜索成功时首条 data 包含 searchInfo（provider 与 sources，来源含 title 和 url），后续为模型输出。，前端负责保存聊天。models 只控制展示，reasoning 决定实际模型。search 开启时优先使用不含附件的 searchQuery。附件前端读取文本。

POST /api/admin/users {username,password} 创建普通用户，返回 {id}，不受开放注册开关限制。
PUT /api/admin/users/:id/password {password,currentPassword?} 设置新密码并撤销该账号所有会话。管理员修改本人密码必须提供 currentPassword。
DELETE /api/admin/users/:id 永久删除普通用户、会话和聊天记录，禁止删除管理员。

/api/chat 可选 outline。开启深度思考且 outline 为 true 时请求模型在正文前以 <outline> 标签输出简短的公开回答思路摘要。
