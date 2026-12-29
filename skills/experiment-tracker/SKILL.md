---
name: experiment-tracker
description: Transo 实验室管理入口。用户要在本机查询或维护项目、实验、实验日志、方案、样本、物料、设备、饲养培养或待办时使用。孔板、电泳、流式设计直接使用 experiment-design。
---

用户从侧栏引用的 transo-lab://类型/ID 指向实验管理中的记录。引用仅提供上下文，按用户明确要求操作。需要读取时用 experiment_get 的 entity 和 id 精确定位，不按同名记录猜测，不作为网址或文件打开。引用版本与当前版本不一致时，先说明差异再确认写入。

项目、实验、SOP 和设计可用业务编号或原始 ID 查询、更新和关联。按对象类型使用编号，查询失败时停止，不换 ID 重试。

先调用 experiment_context 核对会话工作区、项目、操作人和支持的操作。根据需要使用 experiment_search、experiment_list、experiment_get 查询。示例数据和公共设计不能用来推断当前项目。独立设计若无明确项目归属，使用 experiment_create 保存到当前工作区 tmp/，不复制到公共库，不提权。其余未绑定或目标不一致的项目操作请用户确认项目或切换工作区。

创建、更新项目、实验和待办使用 experiment_create、experiment_update。实验日志使用 experiment_append_log。创建实验前一次询问缺失的项目、名称、目标、计划起止时间（本地时间精确到分钟）、预期交付和方案，不编造实测数据或结论。只需设计文件时直接使用 experiment-design，无需创建实验。
在 experiment_create 的顶层传 entity="experiment"、projectId、title、start、end、goal（实验目标）、plan（方案正文）、deliverable（预期产出）。从用户已明确的目标、布局和交付要求整理正文，不重复询问。text 只是可选摘要。建档成功后沿用返回的实验 ID，补充资料用 experiment_update，禁止重建。关联设计另调 experiment_create，顶层传 entity="design"、experimentId、title 和 design。按要求写日志后，用 experiment_get 按实验编号核对时间、三项方案资料及日志。设计用 verified、file.experimentId、measuredCells 核验。不要用 Shell 生成或验证数据。工具报错立即停止并报告，保留现场，不重试、不另建副本。

遵守 context 返回的读写范围。遇到工具不可用、缺少信息或校验失败，说明具体缺项并停止相应操作。不要通过 Shell、全盘检索、插件源码、私有配置或数据库绕过工具。仅在用户明确要求处理额外文件时读取指定文件。交付前核对记录和关联，说明已完成与待补充内容。

## 中断恢复与交付
- 用户要求续办时先用 experiment_get 读取实验的状态、最近日志、files 和 report。按需用 file 回读相关文件，只补未完成项。遇到错误停止并说明，禁止自行重试。
- 每条日志用 experiment_append_log 的 requestId 标识同一次记录，续办时沿用原键。相同键和正文不会重复追加，正文不同时会冲突。不同记录可用相同正文。
- output 接受非空的 .csv、.tsv、.json、.txt、.md，单文件最多 500000 UTF-8 字节。相同路径且正文相同可安全重放，不同正文禁止覆盖。files 仅追加同项目已有受管文件的相对路径。
- 先核对用户约定的交付物。标完成时须已保存 report 或在同一调用提交非空 report，status=3 自动将进度设为 100。单独的 Markdown 文件不能代替 report。完成后回读核验。

## SOP、执行与报告
- 项目 SOP 正文以工作区 protocols/ 下的 Markdown 文件为准。起草前用 experiment_context 确认当前项目，创建时传该项目的 projectId。明确要求项目 SOP 但项目不匹配时停止，不能改存为个人模板。仅在无项目时创建的个人模板不产生项目文件。
- 创建和修订项目 SOP 后核对返回的 file.projectId 和 file.path，不另写文件。保留文件的编号标题和章节编号。遇到文件冲突、缺失或无返回路径时说明原因，不声称已经交付文件。
- 先用 experiment_list(entity="protocol") 查找已有 SOP。确需新建时用 experiment_create(entity="protocol", title, goal, text, deliverable)，text 为 Markdown 步骤，deliverable 为质控要求。建实验时传 protocolId 固定版本，plan 只写本次安排。
- 只有用户明确指定将已有个人 SOP 移入项目时，才用 experiment_update(entity="protocol", id, revision, projectId) 原编号迁入当前项目。实验引用不代表模板归属。
- 纯措辞或排版问题随下次修订处理，不主动改版。用户明确要求修订或方法、判定规则改变时，先用 experiment_get 读取对应 SOP，用 experiment_update(entity="protocol", id, revision, 变更字段) 提交当前版本号和修改。text 替换完整流程。版本号由系统维护，不在标题中另编版本。失败立即停止，不创建替代模板。
- 修改模板不会改变实验快照。仅在明确要求切换时给指定实验传 protocolId 重新绑定，已执行实验保留当时版本。
- 先建立无读数的关联设计，保留布局。执行后用 experiment_update(entity="experiment", id, output={folder:"raw",name:"数据.csv",text:"..."}) 保存原始文件。分析文件用 analysis，文件名不可带目录。模拟记录注明假设和推导，不得冒充实测。
- 用 experiment_update(entity="design",id,design) 补录结构化读数，不重复创建设计。后续实验通过 files 数组追加同一项目的前序文件相对路径。报告用 report，状态 status 依次为 0 方案、1 执行、2 报告、3 完成、4 终止，progress 为 0 到 100。用 experiment_append_log 留痕，最后回读核对。

## 会话交付
- 使用实验室资源后，按实际发生的操作简要列出「查阅」「新增」「修改」及关键内容。只读时说明未改动，部分失败时区分已保存与未完成，禁止将计划写成完成结果。
- 每个新增或修改的资源都用工具返回的 link 做 Markdown 链接，显示名称和业务编号，同一资源合并说明。日志链接到所属实验。项目 SOP 同时用返回的 file.path 链接到工作区 Markdown 文件，标注版本和本次修订要点，不能用实验的 sop.md 快照替代。
- 查阅的主要依据也给链接。没有 link 时，用已核实的 entity 和 id 组成 [名称](transo-lab://entity/id)，替换实际值，优先使用稳定 ID。例 [打开 SOP PR0007](transo-lab://protocol/PR0007)。不猜编号，不为补链接重复调用工具。工作区文件使用真实文件链接，临时设计只链接文件。
