import {localOwner,type Owned} from './members.ts'
import { images } from './microscopy.ts'
// In-memory fixtures only. Paths and file names are display values.
export type Stage = 'planning'|'running'|'review'|'completed'|'stopped'
export type ProjectResult = Owned & {
  stage: Stage
  conclusion: string
  evidence: string[]
  files: string[]
  time: number
}
export type Project = Owned & {
  id:string, name:string, path:string, intro:string, updated:number
  responsible?:string
  history:ProjectResult[]
}
export function lifecycle(stage:Stage,time:number,conclusion='',evidence:string[]=[],files:string[]=[]):ProjectResult {
  return {ownerId:localOwner.id,stage,time,conclusion,evidence,files}
}
export { active, isClosed } from './recordStatus.ts'
export const currentResult=(project:Project)=>project.history[project.history.length-1]!

export type Allocation = {qty:number,ready:boolean}
export type Material = {
  name:string,code:string,unit:string,locationText:string,allocations:(Allocation|null)[]
}
export type Experiment = Owned & {
  goal:string,deliverable:string,phases:string[],materials:Material[]
  id:string, project:string, name:string, updated:number, status:number, progress:number, summary:string,
  completedOn?:string, start:string, end:string, plan:string, report:string, files:string[],
  logs:Entry[], events:Entry[]
}
export type Picture = {src:string, name:string}
export type Entry = Owned & {time:number, text:string, pictures?:Picture[]}
// Use local calendar dates for both timestamped logs and date-only plan boundaries.
export function calendarDay(time:number){
  const d = new Date(time)
  return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())
}
export const DAY = 86400000
export const date = (time:number) => new Date(time).toISOString().slice(0,10)
export const stamp = (time:number) => new Date(time).toLocaleString([], {month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
export const today = () => {
  const d = new Date()
  return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())
}
export const latest = (a:{updated:number}, b:{updated:number}) => b.updated - a.updated
const now=Date.now()
const ago=(days:number)=>now-days*DAY
const histories:ProjectResult[][]=[
  [lifecycle('planning',ago(30)),lifecycle('running',ago(14))],
  [lifecycle('planning',ago(24)),lifecycle('running',ago(12))],
  [lifecycle('planning',ago(25)),lifecycle('running',ago(18)),
    lifecycle('review',ago(1),'L01 可见多处近圆形细胞密集区，外缘两处标注尚待复核。',['EXP-031','EXP-032'],['02 显微影像/L01/铃兰茎横切面.png','04 分析图版/图版说明.md'])],
  [lifecycle('planning',ago(30)),lifecycle('running',ago(20)),lifecycle('review',ago(7)),
    lifecycle('completed',ago(3),'Q01 细胞外侧的暗环不计入轮廓。斜向条纹也出现在空白区，已单独记录为背景特征。该结论仅适用于本次单视野复核。',['EXP-030'],['02 显微影像/Q01/单细胞相位图.png','02 显微影像/Q01/相位图元数据.csv'])],
]
const projects:Project[] = [
  ['细胞核形态与分裂图像分析','nuclear-morphology','对照核 DNA 荧光图、轮廓和分割标签，检查密集区的计数分歧。'],
  ['结肠腺体免疫组化观察','colon-ihc','整理 FHL2 染色切片的原始视野与染色分离图，记录各区域的形态差异。'],
  ['铃兰茎横切面组织图谱','convallaria-atlas','整理共聚焦横切面上的维管束位置，记录视野边缘的不完整结构。'],
  ['悬浮细胞定量相位成像','cell-phase','记录单细胞相位图中的细胞边缘、背景条纹和空间标尺。'],
].map(([name,path,intro],i)=>({ownerId:localOwner.id,id:'P'+i,name:name!,path:'examples/'+path,intro:intro!,history:histories[i]!,updated:histories[i]!.at(-1)!.time}))

// IDs, review notes, dates and counts are fictional. All time offsets are in days.
type Note = [age:number,text:string,...images:Picture[]]
type Example = {
  id:number, project:number, name:string, status:number, progress:number, period:[number,number],
  summary:string, goal:string, deliverable:string, plan:string, report?:string, files:string[], notes:Note[]
}
// Illustrative review supplies only. Readiness is independent of stock and progress.
function supplies(ex:Example):Material[]{
  const image=ex.files.some(f=>f.endsWith('.png'))
  const review=ex.id===38||ex.id===37
  const done=ex.status===3||ex.status===2
  const labels=Math.max(1,ex.files.length-1)
  return [
    {name:review?'双人复核记录表':'图像登记表',code:review?'DOC-012':'DOC-004',unit:'份',locationText:'资料柜 A · 2 层',
      allocations:[{qty:1,ready:ex.status!==0},review?{qty:1,ready:done}:null,null]},
    {name:'档案标签',code:'LAB-023',unit:'枚',locationText:'耗材柜 B · 1 层',
      allocations:[{qty:1,ready:true},null,{qty:labels,ready:done}]},
    image?{name:'透明标注膜（A4）',code:'FILM-008',unit:'张',locationText:'阅片室 · 3 号抽屉',
      allocations:[null,{qty:review?2:1,ready:done},null]}
      :{name:'归档文件夹',code:'DOC-017',unit:'个',locationText:'资料柜 A · 1 层',allocations:[null,null,{qty:1,ready:false}]},
  ]
}
function sample(ex:Example):Experiment{
  const [start,end]=ex.period
  const logs=ex.notes.map(([age,text,...pictures])=>({ownerId:localOwner.id,time:now-Math.round(age*DAY),text,pictures}))
  const events=[{ownerId:localOwner.id,time:now+start*DAY,text:'建立实验档案'},...logs.slice().reverse().map(log=>({
    ownerId:localOwner.id,time:log.time,text:log.text.split('。')[0]!,
  }))]
  return {ownerId:localOwner.id,id:'EXP-0'+ex.id,project:projects[ex.project]!.id,name:ex.name,status:ex.status,
    completedOn:ex.status===3?date(calendarDay(logs[0]!.time)):undefined,
    progress:ex.progress,summary:ex.summary,updated:logs[0]!.time,
    start:date(today()+start*DAY),end:date(today()+end*DAY),files:ex.files,
    goal:ex.goal,deliverable:ex.deliverable,phases:[ex.id===35?'历史资料登记':'视野登记',ex.id===35?'表格复核':'图像复核','整理归档'],materials:supplies(ex),plan:ex.plan,report:ex.report??'',logs,events}
}
const experiments=[
  sample({id:38,project:0,name:'密集视野的重叠核复核',status:1,progress:75,period:[-4,5],
    summary:'12 处相邻核已核对 9 处，右下角 3 处待复读。',
    goal:'统一 D03 / F00 密集区域的核边界判读，找出两位复核人的分歧。',deliverable:'区域复核清单和带编号的分割图版。每处争议保留两次判读记录。',
    plan:'对照 D03 / F00 的灰度图与标签图，逐项记录相邻核的边界分歧。遮挡及画面截断的对象单列。',
    files:['02 显微影像/D03-F00/核荧光视野.png','04 分析图版/D03-F00/分割标签.png','03 标注与质检/区域复核清单.csv'],
    notes:[
      [0.02,'右下角 N-10 到 N-12 暂时留空。彩色标签把其中两处拆开了，但回看灰度图，核间的暗带并不连续。已在复核表里标为待复读，等第二位同事独立读完再合并。',images.segments,images.nuclei],
      [0.16,'核对完 N-01 到 N-09。昨晚记成两个核的 N-07 在等高线图上连成一个外圈，今天两人复读后改为“边界不清”，旧值保留在 v1。',images.contours],
      [1.1,'D03 / F00 下半幅比上半幅密得多。先圈出 12 处轮廓相接的位置，没有把切到画面边缘的亮点列进去。',images.nuclei],
      [2.3,'核对文件名。原图和轮廓图来自同一视野，登记为两种显示方式，视野数仍记 1。'],
    ]}),
  sample({id:37,project:0,name:'分裂候选核标注一致性',status:0,progress:20,period:[-2,10],
    summary:'待统一高亮小区域与截边核的标注口径。',
    goal:'核实两份标注中哪些候选区域存在分歧。',deliverable:'候选区域对照图和分歧记录，保留各自的原始标注。',
    plan:'用同一视野的原图和候选掩膜对照两份标注。记录两人意见不一致的位置，候选区与人工确认项分栏。',
    files:['04 分析图版/D03-F00/候选区域.png','03 标注与质检/复核记录.md'],
    notes:[[1,'中间一栏下缘有几个很亮的小点，在右侧全核图上只能看到局部。先放进争议清单，不能只看亮度就写成分裂核。',images.candidates],
      [1.6,'已把“看不清边界”和“画面裁切”拆成两个选项。']]}),
  sample({id:36,project:0,name:'D03 核荧光视野质检',status:3,progress:100,period:[-12,-5],
    summary:'已归档 1 个视野及对应轮廓图。',
    goal:'确认 D03 图版和原视野可逐项对应。',deliverable:'视野质检记录，注明坐标方向和图像来源。',
    plan:'核对视野标识、原图方向和轮廓图坐标，登记背景和细胞分布。',
    report:'D03 / F00 上半幅中央较空，核轮廓集中在下半幅。原图与轮廓图按同一视野归档。相邻核的计数分歧转入 EXP-038。',
    files:['02 显微影像/D03-F00/核荧光视野.png','04 分析图版/D03-F00/等高线.png','03 标注与质检/复核记录.md'],
    notes:[[5,'等高线图的纵轴从下向上递增，原图像素坐标从上向下递增。已在图注里加上方向说明。',images.contours],
      [7,'原图中央偏上可见较大空白区，右下方核轮廓较密。记录为视野分布不均。',images.nuclei]]}),
  sample({id:35,project:0,name:'旧批次核计数表回溯',status:4,progress:35,period:[-11,-4],
    summary:'缺少视野编号，已停止合并旧批次。',
    goal:'查明旧表中重复计数条目的图像来源。',deliverable:'带原始行号的历史计数表及无法追溯的条目清单。',
    plan:'核对历史计数表与图像文件的对应关系，保留无法确认来源的条目。',
    report:'旧表仅保留孔号，无法确认是否与当前视野重复。已单独归档，不纳入本次汇总。',
    files:['03 标注与质检/历史计数表.csv'],
    notes:[[9,'旧表两行都写 D03，缺少 F00 / F01 标记。翻过交接目录，仍没有对应缩略图，已停止合并。'],[10,'从旧工作簿导出原始行号，保留重复项。']]}),
  sample({id:34,project:1,name:'FHL2 染色区域对照',status:1,progress:55,period:[-3,7],
    summary:'已复核两处腺体，待核对右下方横切区域。',
    goal:'梳理 C01 腺体与间质在两种显示方式下的区域对应关系。',deliverable:'同视野对照图和区域索引，注明尚未确认的区域。',
    plan:'在 C01 同一视野中对照原始染色图与伪彩图，分别记录腺体和间质区域。',
    files:['02 显微影像/C01/FHL2 免疫组化视野.png','04 分析图版/C01/染色分离.png','03 标注与质检/区域复核清单.csv'],
    notes:[[0.2,'右下方接近圆形的腺体在原图中可见棕色边界，分离图上对应一圈绿色信号。两图显示范围不同，复核表只记位置，不填强度差值。',images.ihc,images.separation],
      [1.3,'左上角两处腺体在切片边缘截断，已在 C01 记录里标记。',images.ihc],
      [2,'补写伪彩图图例，避免将绿色误读为另一份荧光样本。',images.separation]]}),
  sample({id:33,project:1,name:'结肠腺体切片视野登记',status:3,progress:100,period:[-9,-7],
    summary:'C01 原图及图例已归档。',
    goal:'完善 C01 的图像来源信息。',deliverable:'图像元数据表，记录视野编号及文件校验信息。',
    plan:'核对组织来源、染色名称及衬染信息。',report:'登记一幅结肠腺体视野，保留棕色和蓝紫色两类信号的原始显示。',
    files:['02 显微影像/C01/FHL2 免疫组化视野.png','02 显微影像/C01/影像元数据.csv'],
    notes:[[7,'补齐 C01 的 FHL2、DAB 和苏木精衬染信息。比例尺未随图提供，未填写实际长度。',images.ihc],[8,'确认预览图和原图为同一视野。']]}),
  sample({id:32,project:2,name:'维管束分布标注复核',status:2,progress:90,period:[-15,3],
    summary:'待复核图版中靠近切面外缘的标注。',
    goal:'区分 L01 视野内完整与边缘截断的标注区域。',deliverable:'横切面图版说明与边缘区域复核清单。',
    plan:'对照同一横切面内完整可见和边缘截断的组织区域，整理图版说明。',
    report:'横切面可见多处小细胞密集的近圆形区域。右下方外缘呈弧形。图版只展示当前视野，未推算整根茎的维管束总数。',
    files:['02 显微影像/L01/铃兰茎横切面.png','04 分析图版/图版说明.md'],
    notes:[[1.2,'右下弧线附近两处标注与外缘重叠，图版上先撤掉编号，保留在待复核表。',images.lily],[3.4,'统一图例中的方向，以图像上方为上，不推断植株的实际朝向。']]}),
  sample({id:31,project:2,name:'铃兰茎横切面图版整理',status:3,progress:100,period:[-16,-14],
    summary:'L01 总览图和来源说明已核对。',
    goal:'建立铃兰茎横切面图版的来源索引。',deliverable:'图版目录与公开图像出处说明。',
    plan:'登记公开共聚焦图像的样本名称与图版范围。',report:'图版展示铃兰茎的局部横切面。源数据与展示图分开登记，展示图不作为原始通道数据。',
    files:['02 显微影像/L01/铃兰茎横切面.png','01 项目文档/参考资料/影像出处.md'],
    notes:[[14,'检查了外缘弧线和画面方向。当前 PNG 保留了坐标轴，已标为展示图。',images.lily],[15,'核对物种中文名为铃兰，修订图版标题。']]}),
  sample({id:30,project:3,name:'单细胞相位图背景复核',status:3,progress:100,period:[-16,-8],
    summary:'已记录背景条纹和细胞边缘暗环。',
    goal:'记录 Q01 的背景特征与细胞边缘之间的区别。',deliverable:'带视野编号的相位图及背景观察记录。',
    plan:'核对悬浮细胞定量相位图的比例尺和背景，记录影响轮廓判读的区域。',
    report:'图中偏右的亮圆形区域周围有一圈暗带，背景存在斜向条纹。已将两者分开记录，未把暗带计入细胞轮廓。',
    files:['02 显微影像/Q01/单细胞相位图.png','03 标注与质检/复核记录.md'],
    notes:[[8,'回看右侧细胞，亮区外侧的暗环在左下方最明显。最终图注将暗环标为待解释的边缘信号。',images.phase],[10,'背景中能看到斜向明暗条纹，空白区也存在，已登记为背景特征。',images.phase]]}),
]
export const demo={projects,experiments,recent:['P0','EXP-038','P1']}
export function match(e:Experiment,query:string){
  const entries:[string,number][]=[[e.name,1],[e.id,1],[e.summary,1],[e.plan,0],[e.report,3]]
  entries.push([e.goal,0],[e.deliverable,0])
  for(const m of e.materials)entries.push([[m.name,m.code,m.locationText].filter(Boolean).join(' · '),0])
  for(const f of e.files) entries.push([f,2])
  for(const log of e.logs) entries.push([log.text,1])
  return entries.find(([text])=>text.toLowerCase().includes(query.trim().toLowerCase()))
}
