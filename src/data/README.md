# 实验管理数据模型与协作边界

[代码入口](./index.ts) · [实体目录](./catalog.ts) · [关联表](./relations.ts) · [访问规则](./access.ts) · [测试](../../tests/data.test.ts)

本版完成类型整理、本地存储适配和协作规则设计。当前客户端仍以 `local-owner` 运行。实验室台账现由内置模块管理。实验管理宿主统一提供本机 SQLite 读写、图片、示例文件、MiniSearch 检索和 DSH 原生工具。没有启用远程数据库、账号认证、成员邀请或后台同步，也没有自动上传已有记录。

## 维护入口

| 代码 | 负责维护的内容 |
| --- | --- |
| [identity.ts](./identity.ts) | 成员、人员、工作区、成员资格、项目授权与旧记录归属 |
| [projects.ts](./projects.ts) | 项目、阶段成果、实验、材料计划、日志、图片及附件元数据 |
| [planning.ts](./planning.ts) | 日程、待办、计时器及今日与日历的展示数据 |
| [design.ts](./design.ts) | 孔板、分组、孔位、电泳、模板及流式和文档设计 |
| [care.ts](./care.ts) | 动物与细胞档案、位置、架位图和变更历史 |
| [lab.ts](./lab.ts) | Lab 的人员配置、样本、设备、库存、业务流水、字段与视图契约 |
| [local.ts](./local.ts) | 偏好、目录句柄、节假日缓存 |
| [keys.ts](./keys.ts)、[storage.ts](./storage.ts)、[projectStore.ts](./projectStore.ts) | V1 存储键、列表与整册读写、逐项目保存和恢复 |
| [shared.ts](./shared.ts) | 协作记录信封、共享字段和项目传输转换 |

页面和旧模块可以继续使用兼容导出。新增实体时，在所属领域定义一次，登记到 `Entities` 和 `catalog`，再增加关联、访问测试及迁移说明。组件的弹窗、筛选、选中状态留在视图层。共享层不依赖客户端界面或具体网络框架。

## 本地读写约定

- `../host/lab/` 承载内置台账业务规则，源自 Transo Lab 0.1.7（MIT，见 `licenses/lab-materials-LICENSE.txt`）。`migration.ts` 只读导入旧台账，`store.ts` 在共享 SQLite 库管理记录、流水和编号。`../host/lab.js` 将命令注册到实验管理自己的路由，不加载外部插件、技能或 CLI。`../host/maintenance.js` 扩展台账检查和导出。

- `database.ts` 管理客户端已提交快照和启动迁移。`../host/database.js` 打开旧模板库并按需建表。`../host/repository.js` 负责校验、迁移标记和事务。项目、实验逐条保存，旧版列表保留 JSON 结构，示例数据与真实数据分开。
- 新增数据时先补领域解析和测试，再登记存储键与仓库读写逻辑。通过 `../host/service.js` 提交，成功后更新缓存并使检索索引失效。工具只允许明确列出的实体和动作。界面显示字段和工具返回字段应分别检查。
- `search.ts` 统一 MiniSearch 规则。全局检索复用宿主索引，实验与设计等页面也可以对当前列表使用同一规则，保留演示数据和页面独有的筛选能力。
- 下面的协作模型仅供将来参考，本地版本不启用远程读写。

## 当前数据与目标归属

下表的服务端是未来的工作区协作服务。内置 Lab 模块保留台账命令和事务，协作接口应复用它的业务规则，避免两套库存和两套项目。

| 数据 | 当前维护位置 | 协作版本的权威来源与范围 |
| --- | --- | --- |
| 登录成员、工作区、成员资格、授权 | 本地单成员，工作区和授权待接入 | 服务端维护身份和授权。人员可以没有登录账号 |
| 人员、字段、预警、保存的样本视图 | Lab 配置 | 服务端工作区。操作人偏好留在设备，审计用登录身份 |
| 项目、阶段、结论、证据 | 新建项目逐条存本地，演示项目只保存负责人 | 服务端项目范围。设置、资源、档案均引用同一项目 ID |
| 实验、计划、耗材分配、日志、事件、报告 | 正式记录按实验写入 SQLite，示例刷新重置 | 服务端继承项目权限。日志、成果变更建议追加版本 |
| 项目附件 | 目录路径在本机，文件对象与预览地址在会话内 | 明确选择共享后，服务端保管文件对象及元数据，按项目鉴权 |
| 样本、存储树、设备、预约、使用、维护 | Lab 台账 | 服务端。共用设备和存储树归工作区，关联项目的记录再检查项目权限 |
| 物料、批次、出入库流水、审批、审计 | Lab 台账 | 服务端。库存余额、审批、流水在同一事务内更新，流水只能追加 |
| 动物、细胞、架位及位置历史 | 本机按成员分册，示例分册独立 | 服务端。共用架位归工作区，档案按项目限制。无权查看时只返回占用状态 |
| 设计、模板 | 本地设计和模板覆盖项，内置模板随包 | 共享库由服务端维护，示例、内置模板、置顶、预览尺寸和撤销历史留本机 |
| 个人日程、待办、倒计时 | 本地按拥有者过滤 | 默认个人私有，项目引用不扩大可见性。计时运行状态、扬声器、Webhook 地址与投递记录不进协作接口 |
| 偏好、目录授权、节假日、最近访问、选区 | 设备或会话 | 设备维护。目录刷新后须重新选择，节假日缓存可重建 |
| 今日聚焦、月周日时间线、项目周期及进度统计 | 运行时计算 | 用可读数据计算，不能单独编辑或建立第二份主表 |

## 关联关系

图中实线表示归属，虚线表示引用。多对多通过成员资格、项目授权或明细记录表达。

```mermaid
erDiagram
  WORKSPACE ||--o{ MEMBERSHIP : contains
  MEMBER ||--o{ MEMBERSHIP : joins
  PERSON o|..o| MEMBERSHIP : linked
  WORKSPACE ||--o{ PROJECT : contains
  MEMBERSHIP ||--o{ PROJECT_GRANT : receives
  PROJECT ||--o{ PROJECT_GRANT : grants
  PERSON o|..o{ PROJECT : responsible
  PROJECT ||--o{ EXPERIMENT : contains
  PROJECT ||--o{ ATTACHMENT : contains
  PROJECT ||--|{ PROJECT_RESULT : history
  PROJECT_RESULT }o..o{ EXPERIMENT : evidence
  EXPERIMENT ||--o{ LOG_ENTRY : records
  PROJECT o|..o{ SAMPLE : references
  SAMPLE o|..o{ SAMPLE : parent
  STORAGE_NODE o|..o{ SAMPLE : stores
  PROJECT o|..o{ CARE_RECORD : references
  RACK o|..o{ CARE_RECORD : placement
  EQUIPMENT ||--o{ RESERVATION : schedules
  EQUIPMENT ||--o{ USAGE : records
  EQUIPMENT ||--o{ MAINTENANCE : records
  RESERVATION o|..o| USAGE : fulfills
  USAGE }o..o{ SAMPLE : uses
  MATERIAL ||--o{ BATCH : contains
  BATCH ||--o{ STOCK_TX : ledger
  BATCH ||--o{ APPROVAL : requests
  APPROVAL o|..o| STOCK_TX : authorizes
  MEMBER ||--o{ APPOINTMENT : owns
  MEMBER ||--o{ TODO : owns
  MEMBER ||--o{ TIMER : owns
  PROJECT o|..o{ APPOINTMENT : references
  EXPERIMENT o|..o{ TODO : references
  EXPERIMENT o|..o{ TIMER : references
  TODO o|..o{ TIMER : references
  DESIGN ||--o{ GEL_REFERENCE : snapshots
  TEMPLATE o|..o{ GEL_REFERENCE : source
```

### 约束与例外

- **身份与负责人**。成员 ID 表示登录主体。人员 ID 表示实验室人员，离职后停用并保留历史。一个工作区内同一成员只对应一条成员资格，人员绑定可为空且非空时唯一。负责人、样本持有人、操作人和创建人分别记录。当前 Lab 人员是姓名数组，样本负责人存于 `fields.trackerResponsible`。后续映射为 `responsibleId`，同名或缺失时等待人工匹配，禁止按姓名授予权限。
- **项目与实验**。每个实验属于一个项目。项目至少有一条阶段历史，末条代表当前阶段。证据只能指向本项目实验。实验材料按阶段索引分配，当前材料代码为计划快照，不能据此扣库存。设计可保存到本机公共目录、项目目录或实验目录。
- **资源与库存**。样本父子链及存储树禁止成环。预约与实际使用指向同一设备。预约、使用、库存流水、审批可以关联项目。每个批次属于一种物料，流水与审批的批次及物料必须一致。设备使用引用样本时逐项校验访问权。审计事件依实体类型和 ID 定位原记录，并继承其访问范围。
- **空间**。架号在工作区内唯一，档案编号按工作区和类别唯一。一个在册档案至多占一格。位置必须在范围内，同类架之间移动。对非空位置建立唯一约束 `(workspaceId, rackId, slot)`。移动和历史写入同一事务，归档释放位置。旧历史只有位置文本，按快照保留。
- **设计**。设计文件由 [designFile.ts](./designFile.ts) 统一解析和写入，SQLite 保存文件索引和置顶状态。矩阵长为行数乘列数，0 为空，正值指向条件编号，孔位附加条件与主条件引用同一列表。电泳导入保留当时的模板版本、条带颜色和高亮，修改模板不回写旧图。
- **个人计划**。日期采用本地日历日，项目计划含结束日，日历展示使用左闭右开区间。计时器使用毫秒时间戳与 runId 区分每轮。引用目标归档或权限被收回时保留私人内容，隐藏无权访问的名称、摘要与跳转。

## 只读与读写

仅有 `read`（只读）和 `write`（包含读写）两种授权。缺少授权表示拒绝。工作区成员资格决定上限，项目权限只能进一步收窄。旧版 owner、editor、viewer 是本地展示角色，不能用来签发服务端权限。

| 工作区 | 项目授权 | 工作区公共业务记录 | 该项目及其关联记录 |
| --- | --- | --- | --- |
| 非成员或停用 | 任意 | 拒绝 | 拒绝 |
| 只读 | 无 | 只读 | 拒绝 |
| 只读 | 只读或读写 | 只读 | 只读 |
| 读写 | 无 | 读写 | 拒绝 |
| 读写 | 只读 | 读写 | 只读 |
| 读写 | 读写 | 读写 | 读写 |

1. 服务端依据会话确定成员，在同一工作区加载有效成员资格、目标记录及授权。成员资格唯一键为工作区与成员，项目授权唯一键再加项目。项目自身取记录 ID，子项取所属项目。可选关联只有明确为 null 才视为未挂项目，缺失或空字符串拒绝。客户端传来的操作者、归属或权限不可用于鉴权。
2. 通过 `canAccess` 过滤列表、详情、搜索、统计、导出和附件。先过滤再聚合、分页，不能通过标题、数量、链接或日历推断私有信息。普通业务写权限不能修改成员资格、项目授权或审计记录。创建项目需工作区读写，由受信服务事务创建项目和首个授权。
3. 编辑时先依据数据库旧值授权，再由 `checkUpdate` 比较版本。无权限返回 403，版本过期返回 409。使用工作区、记录 ID 和旧版本进行条件更新，成功递增版本并写入日志。跨项目变更调用 `canMoveProjectLink` 检查两端。所有外键均限制在同一工作区。业务状态与审批约束仍须独立验证。
4. 共享记录的 revision 从 1 开始，服务端生成审计人员和 UTC 时间。归档优先，存在引用时禁止级联硬删除。离线时可保留本地草稿，重连后重新鉴权，过期版本不自动覆盖。
5. 本地 `canUseLocal` 仅处理 V1 记录归属，participantIds 只提供既有可见性。已接入日历、今日、项目保存与计时器相关路径。本地存储和界面控件无法替代服务端访问控制。

## 接入顺序与验收

- **本版**。统一数据契约和存储键，维持原有 V1 数据格式。共享权限函数、项目转换和回归测试可独立运行。未接入的目标实体在目录中标记为 planned。
- **服务端接入**。先建立工作区、成员、人员映射和项目授权，再接入项目、实验及附件。逐条核验历史证据和文件引用。示例不迁移，现有路径只留本机。共享接口仅接收明确列出的字段，类型声明之外还需运行时校验。
- **台账迁移**。按稳定 ID 建立映射，核对历史项目代码、人员、样本谱系和位置冲突。保留迁移清单与原始备份，按批次幂等导入，对账完成后再切换写入来源。停用旧写入口，避免两个数据源同时接受修改。
- **上线前**。用两个真实会话验证撤权、跨工作区、读写降级、同时抢占架位、库存重复提交与版本冲突。当前自动化测试验证纯函数和本地读写，不代表远程协作已上线。

### 本机实验方案模板

`protocol/model.ts`、`protocol/validate.ts` 定义 Reasona V1.1 方案文档与保存校验。内置目录由插件分发，个人模板和收藏经 `src/host/protocols.js` 读写宿主 SQLite 的 templates 和 favorites 表。修改和归档使用 revision 做并发检查。当前仅保留最新内容，revision 不代表可恢复的历史版本。此处的个人方案模板与 `Entities['templates']`（Marker / Ladder）分开保存，尚未接入协作实体或项目方案。
