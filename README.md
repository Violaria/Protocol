# Armillary Protocol

[Armillary 总览](https://gitlab.rothmary.com/Armillary/Armillary/-/blob/main/README.md) · [内核](https://gitlab.rothmary.com/Armillary/Kernel/-/blob/main/README.md) · [服务端](https://gitlab.rothmary.com/Armillary/Server/-/blob/main/README.md) · [客户端](https://gitlab.rothmary.com/Armillary/Client/-/blob/main/README.md)

**Protocol 3.0** 定义 Armillarium、原生客户端、网页与外部应用交换的消息。路由、Schema 和注册表共同生成 Rust 与 TypeScript 绑定。实例实际开放的能力由 `GET /Api/V3/Meta` 和调用方授权共同决定。

[契约来源](#契约来源) · [应用接口](#应用接口) · [设备调用](#设备调用与事件流) · [变更与验证](#构建与验证)

## 契约来源

| 要核对的内容 | 仓库入口 |
| --- | --- |
| 版本、请求头与路径前缀 | [版本注册表](registries/protocol.json) · [headers.json](registries/headers.json) |
| 消息字段、枚举、类型约束 | [消息 Schema](schema/protocol.json) |
| 路径、方法、操作标识与权限范围 | [routes.json](http/routes.json) · [scopes.json](registries/scopes.json) |
| 实例能力、限额和错误分类 | [features.json](registries/features.json) · [limits.json](registries/limits.json) · [faults.json](registries/faults.json) |
| 客户端生成与校验 | [OpenAPI](http/openapi.json) · [Rust](bindings/rust) · [TypeScript](bindings/typescript) |

请求头 `Armillary-Protocol` 的值为 `3.0`，原生路径前缀为 `/Api/V3`。路径和字段名区分大小写。例如模型请求的字段是 `Messages`。OpenAPI 的 `info.version` 使用 `3.0.0`。

### 契约与实例能力

- **模型与配方**　路由向应用提供模型标识，配方限定可调参数。模型结果可以包含候选或异步作业。
- **会话与通知**　关注状态按主体和会话维护。两种语言的客户端可使用[共享测试向量](fixtures/attentionNotifications.json)核对通知行为。
- **调研服务**　`GET /Api/V3/Research/Capabilities` 返回可用的服务商配置结构和网络出口引用名。

## 应用接口

使用模型 API 时，应用自行组织推理过程。使用 Agent API 时，Armillarium 管理任务的执行周期。两类接口共用模型网关、凭据授权、资源配额与用量账本。

| 接口特性 | 模型 API | Agent API |
| --- | --- | --- |
| 调用对象 | 获准访问的模型路由 | 获准使用的智能体配方 |
| 应用提交 | 对话、媒体、工具定义、输出约定和可调参数 | 任务、会话设置、工作区与获准的模型选择 |
| 执行控制 | 调用方应用 | 服务端智能体循环或工作流 |
| 返回结果 | 文本增量、候选、工具调用、用量与完整结果 | 一次性运行结果，或可持续交互的会话及其事件与产物 |
| 授权目录 | `/Api/V3/Models` | `/Api/V3/Recipes` |
| 提交调用 | `POST /Api/V3/Models/{Model}/Calls` | `POST /Api/V3/Recipes/{Recipe}/Runs` |

### 原生协议与兼容入口

Armillary Protocol 3.0 使用 HTTP JSON 和 SSE。应用可查询模型与配方的授权范围及调用契约。`/Api/V3/Meta` 提供版本、功能与限额信息。

- **模型 API**　支持请求预览、增量输出、取消和基于原候选的对话续接。每次调用具有独立标识。应用断线后可凭标识继续读取事件或查询结果。
- **Agent API**　一次性请求也由会话承载。等待审批或核实执行结果时，会话保持开放。多轮交互可通过 `/Api/V3/Sessions` 创建持续会话。
- **OpenAI 兼容接口**
  - `GET /v1/models` 查询获准的模型路由。
  - `POST /v1/chat/completions` 发起对话，支持流式回答、图片、工具与结构化输出。
  - 扩展字段包含调用标识、候选和费用。应用可通过 `armillary.controls` 指定模型开放的可调参数。

完整的原生参数、调用恢复与 Agent 生命周期管理通过 Armillary Protocol 提供。

### 从 OpenAPI 核对调用契约

两个原生创建接口都要求 `Armillary-Protocol` 和 `Idempotency-Key` 请求头。集成时应分别保存创建请求的幂等键、服务端返回的资源标识和事件流的读取位置。

- **模型调用**　`CreateModelCall` 接收 `ModelCallRequest`，必填字段是 `Messages`。响应 `ModelCall` 中的 `Id` 用于后续查询。
  - 创建请求的响应丢失时，以相同主体、幂等键和请求内容重试。复用同一键提交不同内容会产生冲突。
  - 已取得调用标识后，可用 `GET /Api/V3/Calls/{CallId}` 查询状态。续读 `GET /Api/V3/Calls/{CallId}/Events` 时，通过 `Last-Event-ID` 指定已接收的事件位置。
- **配方运行**　`CreateRecipeRun` 接收 `RecipeRunRequest`，必填字段是 `WorkspaceId` 和 `Run`。响应 `RecipeRunView` 同时包含 `SessionId` 和 `Run`，便于继续跟踪会话与执行轮次。

在 Protocol 仓库根目录运行以下 `jq` 查询，可从当前版本的 OpenAPI 定义中提取两个操作的请求与响应类型。

```sh
jq -r '
  .paths[].post? // empty
  | select(.operationId == "CreateModelCall" or .operationId == "CreateRecipeRun")
  | [.operationId,
     .requestBody.content["application/json"].schema."$ref",
     .responses["200"].content["application/json"].schema."$ref"]
  | @tsv
' http/openapi.json
```

### 身份与授权

Armillarium 以主体为单位管理账号和应用的授权。设备配对凭据、浏览器会话和程序调用密钥分别管理。

- **主体与密钥**　每个主体可持有多把独立密钥，分别限定操作范围、模型、配方、工作区和有效期。完整密钥仅在签发时显示一次，各密钥可独立撤销。
- **应用与设备**　配方和路由目录只列出调用方获准访问的资源。应用权限可限定至指定模型路由或单一配方。设备端只接收分配给本机的任务。上游模型服务的凭据由提供服务的 Armillarium 保管。

<details>
<summary>查看控制台如何展示主体、Key ID 和资源授权</summary>

![临时主体的密钥标识、作用域与资源范围](docs/images/readme/grants.png)

密钥标识用于查找和吊销密钥。

</details>

## 设备调用与事件流

| 操作 | HTTP 请求 | 语义 |
| --- | --- | --- |
| `DeviceCalls` | `GET /Api/V3/Devices/{DeviceId}/Calls` | 设备通过 SSE 订阅分配给自己的任务 |
| `ReplyDeviceCall` | `POST /Api/V3/Devices/{DeviceId}/Calls/{CallId}/Reply` | 按原调用标识提交结果 |
| `ModelCallEvents` | `GET /Api/V3/Calls/{CallId}/Events` | 应用读取模型事件，使用 `Last-Event-ID` 续读 |

设备凭据只用于相应设备的成员操作。设备任务的 `CallId` 关联一次派发和回执，模型事件游标记录读取位置。网络断开后应按各自的标识恢复。

[地址与连接管理](https://gitlab.rothmary.com/Armillary/Client/-/blob/main/README.md#异地设备接入)由客户端负责，[订阅授权与回执归属](https://gitlab.rothmary.com/Armillary/Server/-/blob/main/README.md#设备调度与执行结果)由服务端负责。

### 身份核验与一次性配对

1. **建立加密连接**　设备专用连接采用 TLS 1.3 和 `X25519MLKEM768` 混合密钥协商。
   - 经 WSS 反向代理时，节点与 Armillarium 之间仍有一层独立的 TLS 连接。
2. **核验服务身份**　节点使用从可信渠道取得的服务标识与公钥，核对每次连接的 `DeviceHello`。
   - Ed25519 和 ML-DSA-65 两份签名均绑定当前连接和随机挑战。
   - 两项验证均通过后，节点才提交配对凭据或设备凭据。
3. **首次配对**　管理端签发的一次性配对授权最长有效 15 分钟。设备兑换后取得自己的凭据，操作者的管理密钥留在管理端。管理者可以单独撤销未使用的配对授权或已签发的设备凭据。

跨语言实现可对照 [DeviceHello 测试向量](fixtures/deviceHello.json) 逐项核对挑战、连接绑定、签名记录及证明。

## 构建与验证

使用仓库固定的 Rust 工具链、Python 3 和 Node.js 22.18 以上版本。在仓库根目录执行以下检查。

```sh
python3 tools/generate.py --check
python3 tools/openapi.py --check
npm ci
npm test
cargo test --locked
```

修改契约时先更新 Schema、路由或注册表，再运行 `python3 tools/generate.py` 和 `python3 tools/openapi.py`，检查生成差异及共享样例。提交后用 [release.py](tools/release.py) 导出绑定。消费方按同一 Protocol 修订和 Schema 摘要核对制品。

## 行为约定

[应用接口](https://gitlab.rothmary.com/Armillary/Protocol/-/blob/main/semantics/clientApi.md) · [模型结果](https://gitlab.rothmary.com/Armillary/Protocol/-/blob/main/semantics/modelResults.md) · [模型网关](https://gitlab.rothmary.com/Armillary/Protocol/-/blob/main/semantics/modelGateway.md) · [关注与通知](https://gitlab.rothmary.com/Armillary/Protocol/-/blob/main/semantics/attention.md) · [原文与索引](https://gitlab.rothmary.com/Armillary/Protocol/-/blob/main/semantics/sourceMemory.md) · [权限规则](https://gitlab.rothmary.com/Armillary/Protocol/-/blob/main/semantics/permissionRules.md) · [工具 Hook](https://gitlab.rothmary.com/Armillary/Protocol/-/blob/main/semantics/agentHooks.md) · [设备连接](https://gitlab.rothmary.com/Armillary/Protocol/-/blob/main/semantics/deviceEndpoint.md) · [握手证明](https://gitlab.rothmary.com/Armillary/Protocol/-/blob/main/semantics/deviceHello.md)
