import {useState} from 'react'
import {Button,FileTypeIcon,MarkdownText} from '@deepseek-ai/dsh-client-ui-primitives'
import type {Experiment} from './demo.ts'
import {basename} from './directory.ts'
import css from './page.module.css'

import {Materials,materialMatches} from './Materials.tsx'
import {Tabs} from './Tabs.tsx'

type Props={
  editPlan:()=>void
  search:string
  experiment:Experiment
  t:(cn:string,en:string)=>string
  change:(patch:Partial<Experiment>,event:string)=>void
  openFile:(path:string)=>void
}

export function Protocol({experiment:e,t,change,openFile,editPlan,search}:Props){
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
        <p>{e.goal||t('未填写实验目标','No objective provided')}</p>
        {e.plan&&<MarkdownText text={e.plan} labels={{code:{copyLabel:t('复制','Copy'),copiedLabel:t('已复制','Copied')},footnotes:t('脚注','Footnotes')}}/>}
      </section>
    </div>
    <aside>
      <h3>{t('预期产出','Expected output')}</h3>
      <p>{e.deliverable||t('未填写','Not specified')}</p>
      <h3>{t('关联文件','Linked files')} · {e.files.length}</h3>
      {e.files.map(path=><button key={path} title={path} onClick={()=>openFile(path)}><FileTypeIcon path={path} size={17}/><span>{basename(path)}</span></button>)}
      {!e.files.length&&<small>{t('在「实验文件」中关联项目资料。','Link project files in Files.')}</small>}
    </aside>
      </article>}
    </Tabs>
  </section>
}
