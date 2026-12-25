import { RecordMarkdown, recordSummary } from './RecordMarkdown.tsx'
import {ResponsibleField} from './LabReferenceFields.tsx'
import {useState,type FormEvent} from 'react'
import {Button,Modal,Tag} from '@deepseek-ai/dsh-client-ui-primitives'
import {active,currentResult,isClosed,lifecycle,stamp,type Experiment,type Project,type ProjectResult,type Stage} from './demo.ts'
import {useDirectory} from './directory.ts'
import css from './page.module.css'

const stages = {
  planning:['筹备中','Planning','neutral'],
  running:['进行中','Active','info'],
  review:['结题中','Review','warning'],
  completed:['已结题','Completed','success'],
  stopped:['已终止','Stopped','danger'],
} as const
export const stageKeys=Object.keys(stages) as Stage[]
export const stageLabel=(stage:Stage,zh:boolean)=>stages[stage][zh?0:1]
export function StageTag({stage,zh}:{stage:Stage,zh:boolean}){
  return <Tag tone={stages[stage][2]}>{stageLabel(stage,zh)}</Tag>
}

export function resultLabel(r:ProjectResult,zh:boolean){
  if(r.stage==='stopped')return zh?'终止说明':'Reason for stopping'
  if(r.stage==='completed')return zh?'项目结论':'Final conclusion'
  return zh?'结论草稿':'Draft conclusion'
}

type Context={project:Project,rows:Experiment[],zh:boolean}

export function StageEditor({project,rows,zh,save,close}:Context & {
  save:(value:ProjectResult,responsible:string,memberNames:string[])=>void,close:()=>void
}){
  const previous=currentResult(project)
  const [stage,setStage]=useState(previous.stage)
  const [error,setError]=useState('')
  const t=(cn:string,en:string)=>zh?cn:en
  const pending=rows.filter(active).length
  const {data}=useDirectory(project)
  const files=[...new Set([...previous.files,...(data?.entries.filter(e=>!e.folder).map(e=>e.path)??[])])]
  const finish=isClosed(stage)
  const stopped=stage==='stopped'
  const initial=previous.stage==='stopped'
  const labels=stopped?t('终止原因与已有发现','Reason and findings'):t('项目结论','Conclusion')
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    const text=String(form.get('conclusion')??'').trim()
    if(finish&&!text)return setError(t('请填写'+labels,'Please enter '+labels))
    save(lifecycle(stage,Date.now(),text,form.getAll('evidence').map(String),form.getAll('files').map(String)),String(form.get('responsible')??''),form.getAll('memberNames').map(String))
  }
  return <Modal open title={t('更新项目状态与成果','Update project')} closeLabel={t('关闭','Close')} onClose={close} className={css.editDialog}>
    <form className={css.dialogForm} onSubmit={submit}>
      <ResponsibleField zh={zh} value={project.responsible} self memberNames={project.path.startsWith('examples/')?undefined:project.memberNames??[]}/>
      <label>{t('项目状态','Status')}
        <select value={stage} onChange={event=>{setStage(event.target.value as Stage);setError('')}}>
          {stageKeys.map(s=><option key={s} value={s}>{stageLabel(s,zh)}</option>)}
        </select>
      </label>
      {finish&&pending>0&&<small>{t('仍有 '+pending+' 项实验进行中。更新项目状态不会更改实验记录。',pending+' experiments still active. Their status will not change.')}</small>}
      <label>{labels}{finish?' *':t('（草稿）',' (draft)')}
        <textarea key={String(stopped)} name="conclusion" rows={4} required={finish}
          defaultValue={stopped===initial?previous.conclusion:''}
          placeholder={t('写下主要发现、适用范围和仍未解决的问题','Key findings, scope and open questions')}/>
      </label>
      {rows.length>0&&<fieldset className={css.picks}><legend>{t('依据实验','Supporting experiments')}</legend>
        {rows.map(e=><label key={e.id}><input type="checkbox" name="evidence" value={e.id} defaultChecked={previous.evidence.includes(e.id)}/>{e.code??e.id} · {e.name}</label>)}
      </fieldset>}
      {files.length>0&&<fieldset className={css.picks}><legend>{t('成果文件','Deliverables')}</legend>
        {files.map(f=><label key={f}><input type="checkbox" name="files" value={f} defaultChecked={previous.files.includes(f)}/>{f}</label>)}
      </fieldset>}
      {error&&<small role="alert">{error}</small>}
      <div className={css.dialogButtons}>
        <Button onClick={close}>{t('取消','Cancel')}</Button>
        <Button variant="primary" type="submit">{finish&&stage!==previous.stage?t(stopped?'确认终止':'确认结题','Confirm'):t('保存','Save')}</Button>
      </div>
    </form>
  </Modal>
}

export function Outcomes({project,rows,zh,openFile,openEvidence,edit}:Context & {
  openFile:(name:string)=>void,openEvidence:(e:Experiment)=>void,edit:()=>void
}){
  const result=currentResult(project)
  const t=(cn:string,en:string)=>zh?cn:en
  const evidence=rows.filter(e=>result.evidence.includes(e.id))
  return <div className={css.outcome}>
    <section>
      <div className={css.header}>
        <strong>{resultLabel(result,zh)}</strong>
        <Button size="sm" variant="outline" onClick={edit}>{t('编辑成果','Edit results')}</Button>
      </div>
      {result.conclusion?<RecordMarkdown text={result.conclusion} zh={zh}/>:<p>{t('暂无结论。可以先记录阶段性发现，结题时再确认。','No conclusion yet. Record findings here before closing the project.')}</p>}
      <h3>{t('成果文件','Deliverables')}</h3>
      {result.files.map(file=><button key={file} className={css.result} onClick={()=>openFile(file)}><span>{file}</span><small>{t('定位文件','Locate')} ›</small></button>)}
      {!result.files.length&&<small>{t('暂未选取项目文件','No files selected')}</small>}
      <h3>{t('依据实验','Supporting experiments')}</h3>
      {evidence.map(e=><button key={e.id} className={css.result} onClick={()=>openEvidence(e)}>
        <span>{e.code??e.id}　{e.name}<small>{recordSummary(e.summary)}</small></span>
        <small>{e.report?t('查看报告','Report'):t('查看日志','Logs')} ›</small>
      </button>)}
      {!evidence.length&&<small>{t('暂未关联实验','No experiments selected')}</small>}
    </section>
    <aside><strong>{t('项目历程','Project history')}</strong>
      <ol className={css.history}>
        {project.history.slice().reverse().map((r,i)=><li key={i}>
          <time>{stamp(r.time)}</time><div><StageTag stage={r.stage} zh={zh}/>
          {i>0&&r.conclusion&&<details><summary>{resultLabel(r,zh)}</summary><RecordMarkdown text={r.conclusion} zh={zh}/><small>{[...r.evidence,...r.files].join(' · ')}</small></details>}</div>
        </li>)}
      </ol>
    </aside>
  </div>
}
