import {localOwner,memberLabel} from './members.ts'
import {Protocol} from './Protocol.tsx'
import {useState, type FormEvent} from 'react'
import {Button, Input, Modal, MarkdownText} from '@deepseek-ai/dsh-client-ui-primitives'
import {stamp, type Project, type Experiment, type Picture} from './demo.ts'
import {ExperimentStatus} from './ExperimentStatus.tsx'
import {ProjectFiles} from './ProjectFiles.tsx'
import {useDirectory} from './directory.ts'
import type {FileActions} from './fileActions.ts'
import {LogTimeline} from './LogReader.tsx'
import {Tabs} from './Tabs.tsx'
import css from './page.module.css'

type Translate = (cn:string, en:string)=>string
type Props = {
  timers: React.ReactNode,
  project:Project,zh:boolean,actions:FileActions,beforeEdit:(file:string)=>void
  current: Experiment
  change: (patch:Partial<Experiment>, event:string)=>void
  labels: string[]
  t: Translate
  target: {section:number,search:string}
}
type Editor = 'progress'|'note'|'file'|'plan'|'report'
const drafts = new Map<string,{text:string,pictures:Picture[]}>()
function FilePicker({project,files,t}:{project:Project,files:string[],t:Translate}){
  const {data,failed}=useDirectory(project)
  const available=data?.entries.filter(entry=>!entry.folder&&!files.includes(entry.path))
  if(!available)return <small>{failed?t('无法读取项目目录','Cannot read project directory'):t('加载中…','Loading…')}</small>
  if(!available.length)return <small>{t('暂无可关联的项目文件','No additional files available')}</small>
  return <label>{t('从项目资料选择','Choose a project file')}
    <select name="file" required defaultValue="">
      <option disabled value="">{t('请选择文件','Select a file')}</option>
      {available.map(f=><option key={f.path} value={f.path}>{f.path}</option>)}
    </select>
    <small>{t('仅关联原文件，解除关联不会删除文件。','Unlinking leaves the original file intact.')}</small>
  </label>
}
const field=(form:FormData,key:string)=>String(form.get(key)??'').trim()

export function Detail({timers,current:e,change,labels,t,target,project,zh,actions,beforeEdit}:Props){
  // Search results use the section numbers shared with demo.match.
  const sections=[1,2,0,3,4]
  const [tab,setTab]=useState(sections.indexOf(target.section))
  const query=target.search.toLowerCase()
  const [selectedLog,selectLog]=useState(()=>query?e.logs.find(l=>l.text.toLowerCase().includes(query)):undefined)
  const [filter,setFilter]=useState('')
  const logs=e.logs.filter(log=>[log.text,...(log.pictures??[]).map(pic=>pic.name)].join(' ').toLowerCase().includes(filter.trim().toLowerCase()))
  const [selectedFile,selectFile]=useState<string>(()=>query?e.files.find(f=>f.toLowerCase().includes(query))??'':'')
  const [zoom,setZoom]=useState<Picture>()
  const [editor,setEditor]=useState<Editor>()
  const [error,warn]=useState('')
  const [draft,setDraft]=useState(()=>drafts.get(e.id)??{text:'',pictures:[]})
  const titles={
    progress:t('调整计划与进度','Schedule and progress'),
    note:t('写日志','New log'), file:t('关联文件','Link file'),
    plan:t('编辑方案','Edit protocol'),report:t('编辑报告','Edit report'),
  }
  const section=sections[tab]
  const tabs=[t('实验日志','Logs'),t('实验文件','Files'),t('方案','Protocol'),t('报告','Report'),t('变更记录','History')]
  const action=section===1?'note':section===2?'file':section===3?'report':undefined
  function edit(next?:Editor){
    warn('')
    setEditor(next)
  }
  function updateDraft(patch:Partial<typeof draft>){
    const next={...draft,...patch}
    setDraft(next)
    drafts.set(e.id,next)
  }
  function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    if(editor==='progress'){
      const start=field(form,'start'),end=field(form,'end'),status=Number(field(form,'status'))
      if((!!start!==!!end)||start>end)return warn(t('请填写完整有效的起止日期','Check both dates'))
      const progress=status===3?100:Number(field(form,'progress'))
      change({start,end,status,progress,summary:field(form,'summary')},[labels[status],progress+'%',start,end].filter(Boolean).join(' · '))
    }else if(editor==='note'){
      if(!draft.text.trim()&&!draft.pictures.length)return warn(t('请填写内容或添加图片','Enter text or attach an image'))
      const entry={...draft,ownerId:localOwner.id,time:Date.now()}
      change({logs:[entry,...e.logs]},t('追加日志','Log added'))
      setFilter('');selectLog(entry)
      setDraft({text:'',pictures:[]})
      drafts.delete(e.id)
    }else if(editor==='file'){
      const name=String(form.get('file')??'')
      if(!name||e.files.includes(name))return warn(t('请选择未关联的文件','Choose an unlinked file'))
      change({files:[...e.files,name]},t('关联文件 ','Linked ')+name)
      selectFile(name)
    }else if(editor==='plan'){
      change({goal:field(form,'goal'),plan:field(form,'body'),deliverable:field(form,'deliverable')},titles.plan)
    }else if(editor){
      change({[editor]:field(form,'body')},titles[editor])
    }
    edit()
  }
  return <>
    <header className={css.header}>
      <div>
        <div className={css.titleLine}><h1>{e.name}</h1><ExperimentStatus status={e.status} labels={labels}/></div>
        <small>{t('负责人','Owner')} {memberLabel(e.ownerId,zh)}　·　{e.start?e.start+' – '+e.end:t('未排期','Unscheduled')}　·　{t('更新于','Updated')} {stamp(e.updated)}</small>
      </div>
      <div className={css.completion}>
        <progress aria-label={t('实验进度','Progress')} value={e.progress} max={100}/><strong>{e.progress}%</strong>
        <Button size="sm" variant="outline" onClick={()=>edit('progress')}>{t('调整进度','Edit progress')}</Button>
      </div>
    </header>
    {timers}
    {section!==2&&<div className={e.status>=3?css.closedBrief:css.brief}>
      <strong>{e.status===3?t('实验结论','Findings'):e.status===4?t('终止说明','Stopped'):t('当前进展','Progress')}</strong>
      <span>{(e.status===3&&e.report)||e.summary||t('暂无进展说明','No progress summary')}</span>
    </div>}
    {action&&<div className={css.detailAction}>
      <Button variant="primary" onClick={()=>edit(action)}>{action==='note'&&(draft.text||draft.pictures.length)?t('继续写日志','Resume log'):titles[action]}</Button>
    </div>}
    <Tabs id="et-experiment" labels={tabs} value={tab} onChange={setTab}>
      {section===1?<section className={css.logSection}>
        <div className={css.logTools}><strong>{t('实验日志','Logs')} · {logs.length}</strong>
          <Input type="search" value={filter} placeholder={t('搜索日志或图片','Search logs and images')}
            onChange={event=>{setFilter(event.target.value);selectLog(undefined)}}/>
        </div>
        {logs.length?<LogTimeline entries={logs} entry={selectedLog} zh={zh} zoom={setZoom} full/>:
          <p className={css.empty}>{filter?t('没有匹配的日志','No matches'):t('暂无日志','No logs')}</p>}
      </section>:section===2?<ProjectFiles project={project} rows={[e]} experiment={e} initial={selectedFile}
        onSelect={selectFile} zh={zh} actions={actions} beforeEdit={beforeEdit} unlink={path=>{
          change({files:e.files.filter(f=>f!==path)},t('解除关联 ','Unlinked ')+path)
          selectFile('')
        }}/>
      :section===4?<LogTimeline entries={e.events} label={t('变更记录','History')} zh={zh} full/>
      :section===0?<Protocol editPlan={()=>edit('plan')} search={target.section===0?query:''} experiment={e} t={t} change={change} openFile={path=>{selectFile(path);setTab(sections.indexOf(2))}}/>
      :<article className={css.document}>
        <h2>{t('实验报告','Report')}</h2>
        {e.report?<MarkdownText text={e.report} labels={{code:{copyLabel:t('复制','Copy'),copiedLabel:t('已复制','Copied')},footnotes:t('脚注','Footnotes')}}/>:
          <small>{t('暂未填写报告','No report yet')}</small>}
      </article>}
    </Tabs>
    {zoom&&<Modal open title={zoom.name} closeLabel={t('关闭','Close')} onClose={()=>setZoom(undefined)} className={css.imageDialog}>
      <img src={zoom.src} alt={zoom.name}/>
    </Modal>}
    {editor&&<Modal open title={titles[editor]} closeLabel={t('关闭','Close')} onClose={()=>edit()} className={css.editDialog}>
      <form className={css.dialogForm} onSubmit={save}>
        {editor==='progress'?<>
          <div className={css.fields}>
            <label>{t('计划开始','Start')}<Input name="start" type="date" defaultValue={e.start}/></label>
            <label>{t('计划结束','End')}<Input name="end" type="date" defaultValue={e.end}/></label>
            <label>{t('状态','Status')}<select name="status" defaultValue={e.status}>{labels.map((x,i)=><option key={i} value={i}>{x}</option>)}</select></label>
            <label>{t('进度 %','Progress %')}<Input name="progress" type="number" min={0} max={100} required defaultValue={e.progress}/></label>
          </div>
          <label>{t('进度说明','Summary')}<textarea rows={3} name="summary" defaultValue={e.summary}/></label>
        </>:editor==='note'?<>
          <textarea data-modal-autofocus="" rows={5} value={draft.text} placeholder={t('记下刚刚的观察…','Record an observation…')} onChange={event=>updateDraft({text:event.target.value})}/>
          <div className={css.actions}>
            <label className={css.upload}>{t('添加图片','Attach images')}
              <input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" onChange={event=>{
                const files=Array.from(event.target.files??[]).filter(f=>['image/png','image/jpeg','image/webp','image/gif'].includes(f.type))
                updateDraft({pictures:[...draft.pictures,...files.map(f=>({name:f.name,src:URL.createObjectURL(f)}))]})
                event.target.value=''
              }}/>
            </label>
            {draft.pictures.map(pic=><Button key={pic.src} size="sm" onClick={()=>{
              URL.revokeObjectURL(pic.src)
              updateDraft({pictures:draft.pictures.filter(p=>p!==pic)})
            }}>{pic.name} ×</Button>)}
          </div>
        </>:editor==='file'?<FilePicker project={project} files={e.files} t={t}/>:editor==='plan'?<>
          <label>{t('实验目标','Objective')}<textarea name="goal" rows={2} defaultValue={e.goal}/></label>
          <label>{t('方案正文','Protocol')}<textarea name="body" rows={7} defaultValue={e.plan}/></label>
          <label>{t('预期产出','Expected output')}<textarea name="deliverable" rows={3} defaultValue={e.deliverable}/></label>
        </>:<textarea data-modal-autofocus="" rows={10} name="body" aria-label={titles[editor]} defaultValue={e[editor]}/>}
        {error&&<small role="alert">{error}</small>}
        <div className={css.dialogButtons}>
          <Button onClick={()=>edit()}>{editor==='note'?t('暂存草稿','Keep draft'):t('取消','Cancel')}</Button>
          <Button variant="primary" type="submit">{t('保存','Save')}</Button>
        </div>
      </form>
    </Modal>}
  </>
}
