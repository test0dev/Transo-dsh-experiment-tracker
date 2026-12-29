---
name: experiment-design
description: 使用 Transo 实验管理设计、模拟、查看或编辑孔板（含 96 孔实验方案）、电泳和流式布局，交付 .plate、.gel、.flow 文件。直接使用实验管理原生工具。
---

用户从侧栏引用的 transo-lab://类型/ID 指向实验管理中的记录。引用仅提供上下文，按用户明确要求操作。需要读取时用 experiment_get 的 entity 和 id 精确定位，不按同名记录猜测，不作为网址或文件打开。引用版本与当前版本不一致时，先说明差异再确认写入。

项目、实验、个人 SOP 和设计可用业务编号或原始 ID 查询、更新和关联。按对象类型使用编号，查询失败时停止，不换 ID 重试。

1. 首先调用 experiment_context，传入 kind 为 plate、gel 或 flow。返回的 project 是当前会话绑定的项目，example 是可直接传给 design 的标准示例，sizes 列出可用行列。交付位置以 designDirectory 为准。已绑定项目使用当前工作区 designs/，指定实验时使用 experiments/<实验编号>/designs/。有工作区但无法判定项目归属时，独立设计交付到当前工作区 tmp/。无工作区、项目已关闭或明确指定的项目不一致时先确认，不要猜测。
2. 单独交付设计时不需要新建实验或询问实验日期。仅在明确要关联已有实验时传 experimentId。新建正式实验另见 experiment-tracker。编辑前用 experiment_get 获取已有设计，公共库只能作为参考。
3. 新建用 experiment_create，参数为 entity 设为 design、title 和 design 对象。仅传设计内容，插件负责编号、ID、归属、文件路径、写入和校验。更新用 experiment_update，传 entity、id 及需要变更的 title 或 design 字段。数组按整体替换。
4. 例如用户要测试用的 96 孔模拟方案，调用 experiment_context({"kind":"plate"})，直接复用返回的 8×12 example，按需调整分组、标注和 notes。标题和说明标明模拟用途。不要把模拟内容当作实测结果。真实设计需确认缺失信息。marks 按行排列，长度等于 rows 乘 cols，0 表示空白，正整数从 1 开始对应 labels。
   孔位读数写入 wells 的对应孔位，键为从 0 开始的行优先索引。readings 数组中每项包含 metric（指标名）、value（数值）和可选的 unit（单位）。零值保留，缺测留空。仅使用用户提供的读数或明确要求的模拟数据。更新 wells 前先读取原设计，保留未修改的孔位、读数和备注。
   电泳和流式用 design.readings 保存数值，按从 0 开始的行优先索引（行号 × cols + 列号）映射到读数数组，每条使用相同的 metric、value 和可选 unit。电泳按刻度行与泳道定位，参考泳道不填读数，标尺、分组和示例标注不代表测量结果。流式按样本行和检测项目列定位，保留原始指标名与单位。仅录入用户提供或明确要求模拟的数据，缺测省略，零值保留。
   更新前用 experiment_get 核对布局与文件。同一布局仅提交需更新位置的完整读数数组，空数组清除该位置。改变行列数时需按新位置提交全部读数。修改已有读数时回读核对指标、数值、单位和所在位置。
   notes 使用简短的 Markdown 段落。首段概括设计目的，必要时用小标题和列表说明分组、图例或注意事项，避免重复标题和逐项抄录画板数据。
5. 返回 verified 为 true 时已完成文件回读。直接核对 kind、file.projectId、file.experimentId、file.path 及 measuredCells，不再重复查询。scope 为 temporary 时插件已经回读校验，直接交付 tmp/ 下的链接，不再查库。用返回的工作区相对路径交付可点击链接，说明设计编号和模拟范围。scope 为 library 的路径属于公共库，不是工作区文件。

本流程只使用 experiment_* 原生工具。禁止将交付物写入或复制到 ~/.transo 或公共设计库，禁止申请 danger-full-access。缺少 experiment_context 或新版设计工具时，提示完全退出并重启 Transo 后新开会话。不要运行 Shell、搜索主目录、查看插件源码、配置或数据库，也无需申请音乐、桌面、文档或下载目录权限。工具报错立即停止并报告，保留现场，不重试、不另建副本。

交付时简述查阅、新增或修改了哪些设计及具体变化，只读时说明未改动。已入库设计用返回的 link 生成 [编号与名称](链接) 直达设计库，并保留工作区文件链接。查阅时可用已核实的设计 ID 组成 transo-lab://design/ID。临时设计只链接真实文件。失败时明确已保存和未完成的部分，不编造链接。
