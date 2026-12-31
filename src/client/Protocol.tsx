import { recordSummary } from './RecordMarkdown.tsx'
import {DesignFileIcon as FileTypeIcon} from './design/DesignFileIcon.tsx'
import {documentPath,documentPaths,planPath,sopPath} from '../data/experimentDocuments.ts'
import {request,type Library} from './templates/library.ts'
import {useEffect,useState} from 'react'
import {Button} from '@deepseek-ai/dsh-client-ui-primitives'
import type {Experiment,Project} from './projectModel.ts'
import {basename,useDirectory,fileLabel} from './directory.ts'
import css from './page.module.css'

import {Materials,materialMatches} from './Materials.tsx'
import {Tabs} from './Tabs.tsx'

type Props={
  newer?:number
  zh:boolean
  editPlan:()=>void
  search:string
  project:Project
  experiment:Experiment
  t:(cn:string,en:string)=>string
  change:(patch:Partial<Experiment>,event:string)=>Promise<boolean>
  openFile:(path:string)=>void
}

export function usePersonalSops(enabled:boolean){
  const [docs,setDocs]=useState<Library['docs']>()
  const [failed,fail]=useState(false)
  useEffect(()=>{
    if(!enabled)return
    const ctrl=new AbortController()
    setDocs(undefined)
    fail(false)
    request<Library>(undefined,ctrl.signal).then(l=>{
      if(!ctrl.signal.aborted)setDocs(l.docs.filter(d=>!d.archived))
    }).catch(()=>{if(!ctrl.signal.aborted)fail(true)})
    return ()=>ctrl.abort()
  },[enabled])
  return {docs,failed}
}

export function Protocol({zh,project,experiment:e,t,change,openFile,editPlan,search,newer}:Props){
  const sop=e.sop
  const {linkedFiles:files}=useDirectory(project,e)
  const docs=documentPaths(e)
  const linkedFiles=files.filter(path=>!docs.includes(path))
  const match=search?e.materials.find(m=>materialMatches(m,search)):undefined
  const [tab,setTab]=useState(match?1:0)
  const [phase,setPhase]=useState(Math.max(0,match?.allocations.findIndex(Boolean)??0))
  return <section className={css.planTabs}>
    {!tab&&<div className={css.detailAction}><Button size="sm" variant="outline" onClick={editPlan}>{t('编辑方案','Edit protocol')}</Button></div>}
    <Tabs id="et-protocol" labels={[t('方案内容','Protocol details'),t('物料清单','Materials')]} value={tab} onChange={setTab}>
      {tab===1?<Materials experiment={e} t={t} change={change} phase={phase} setPhase={setPhase} initialSearch={match?search:''}/>:
      <article className={css.protocol}>
    <div className={css.protocolMain}>
      <section>
        <h2>{t('实验方案','Protocol')}</h2>
        <p>{recordSummary(e.goal||e.plan)||t('未填写实验目标','No objective provided')}</p>
        <Button size="sm" variant="outline" onClick={()=>openFile(documentPath(e.code,planPath))}>{t('预览方案','Preview protocol')}</Button>
      </section>
      <section>
        <h3>{t('标准操作规程','Standard operating procedure')} · SOP</h3>
        {sop?<>
          <strong>{[sop.body.code,sop.body.title,'v'+sop.revision].filter(Boolean).join(' · ')}</strong>
          {newer&&<small className={css.sopUpdate}>{t('有新版本','Update available')} v{newer} · {t('在编辑方案中更新','Update in Edit protocol')}</small>}
          <p>{recordSummary(sop.body.sections[1]||sop.body.method||sop.body.domain||'')}</p>
          <Button size="sm" variant="outline" onClick={()=>openFile(documentPath(e.code,sopPath))}>{t('预览 SOP','Preview SOP')}</Button>
        </>:<p>{t('未关联 SOP','No SOP linked')}</p>}
      </section>
    </div>
    <aside>
      <h3>{t('预期产出','Expected output')}</h3>
      <p>{recordSummary(e.deliverable)||t('未填写','Not specified')}</p>
      <h3>{t('关联文件','Linked files')} · {linkedFiles.length}</h3>
      {linkedFiles.map(path=><button key={path} title={path} onClick={()=>openFile(path)}><FileTypeIcon path={path} size={17}/><span>{fileLabel(path,e.code,zh)}{basename(path)}</span></button>)}
      {!linkedFiles.length&&<small>{t('在「实验文件」中关联项目资料。','Link project files in Files.')}</small>}
    </aside>
      </article>}
    </Tabs>
  </section>
}
