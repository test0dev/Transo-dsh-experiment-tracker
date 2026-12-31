import {useState,type FormEvent} from 'react'
import {Button,Input,Modal} from '@deepseek-ai/dsh-client-ui-primitives'
import type {Allocation,Experiment,Material} from './projectModel.ts'
import css from './page.module.css'

type Props={
  experiment:Experiment
  t:(cn:string,en:string)=>string
  change:(patch:Partial<Experiment>,event:string)=>Promise<boolean>
  phase:number,setPhase:(i:number)=>void,initialSearch:string
}

export function materialMatches(m:Material,term:string){
  return [m.name,m.code,m.locationText].filter(Boolean).join(' · ').toLowerCase().includes(term.trim().toLowerCase())
}
function total(m:Material){
  return Number(m.allocations.reduce((sum,a)=>sum+(a?.qty??0),0).toPrecision(12))
}

export function Materials({experiment:e,t,change,phase,setPhase,initialSearch}:Props){
  const {materials,phases}=e
  const [query,search]=useState(initialSearch)
  const [onlySelected,filter]=useState(false)
  const [editor,edit]=useState<number|'newPhase'|'rename'>()
  const [error,warn]=useState('')
  const [message,notify]=useState('')
  const current=typeof editor==='number'?materials[editor]:undefined
  const allocation=current?.allocations[phase]
  const phaseEditor=editor==='newPhase'||editor==='rename'
  const phaseName=phases[phase]!
  const visible=materials.map((m,i)=>({m,i,a:m.allocations[phase]}))
    .filter(({m,a})=>(!onlySelected||a)&&materialMatches(m,query))
  function open(next?:typeof editor){warn('');edit(next)}
  function switchTo(i:number){setPhase(i);notify('');search('')}
  function allocate(i:number,next:Allocation|null){
    const m=materials[i]!
    const allocations=m.allocations.slice()
    allocations[phase]=next
    const updated=materials.slice()
    updated[i]={...m,allocations}
    notify('')
    change({materials:updated},[phaseName,m.name,next?next.qty+' '+m.unit+' · '+(next.ready?t('已备齐','Ready'):t('待准备','Pending')):t('取消选用','Deselected')].join(' · '))
  }
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    const field=(key:string)=>String(form.get(key)??'').trim()
    const name=field('name')
    if(!name)return warn(t('请填写名称','Enter a name'))
    if(phaseEditor){
      const next=editor==='rename'?phase:phases.length
      if(phases.some((p,i)=>p===name&&i!==next))return warn(t('阶段名称已存在','Phase already exists'))
      const names=phases.slice()
      names[next]=name
      if(!await change({phases:names},editor==='rename'?phaseName+' → '+name:t('新增阶段','Added phase')+' · '+name))return warn(t('保存失败，请重试','Could not save. Please retry.'))
      switchTo(next);filter(false);open();return
    }
    const code=field('code'),unit=field('unit'),qty=Number(field('qty'))
    if(!unit||!Number.isFinite(qty)||qty<=0)return warn(t('请填写单位和有效的正数用量','Enter a unit and a positive quantity'))
    if(materials.some((m,i)=>i!==editor&&(code?code===m.code:m.name===name&&m.unit===unit)))
      return warn(t('清单中已有此物料，请直接勾选。','Already listed. Select the existing item.'))
    const allocations=current?.allocations.slice()??[]
    allocations[phase]={qty,ready:!!allocation?.ready&&qty===allocation.qty&&unit===current?.unit}
    const updated=materials.slice()
    updated[typeof editor==='number'?editor:materials.length]={name,code,unit,locationText:field('location'),allocations}
    if(!await change({materials:updated},[phaseName,current?t('修改物料','Updated material'):t('添加物料','Added material'),name,qty+' '+unit].join(' · ')))return warn(t('保存失败，请重试','Could not save. Please retry.'))
    search('');open()
  }
  const title=editor==='rename'?t('重命名阶段','Rename phase'):editor==='newPhase'?t('添加阶段','Add phase'):
    current?t('编辑物料','Edit material'):t('添加物料','Add material')
  return <div className={css.materialPlan}>
    <div className={css.phaseRail}>
      <div className={css.phaseTitle}><strong>{t('方案阶段','Phases')}</strong>
        <Button size="sm" onClick={()=>open('newPhase')}>{t('添加阶段','Add phase')}</Button>
      </div>
      <div role="tablist" aria-label={t('方案阶段','Phases')} aria-orientation="vertical">
        {phases.map((name,i)=>{
          const planned=materials.filter(m=>m.allocations[i])
          const ready=planned.filter(m=>m.allocations[i]?.ready).length
          return <button key={i} type="button" role="tab" id={'phase-'+i} aria-controls="phase-materials" aria-selected={phase===i}
            onClick={()=>switchTo(i)} onKeyDown={event=>{
              if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return
              event.preventDefault()
              const next=event.key==='Home'?0:event.key==='End'?phases.length-1:(i+(event.key==='ArrowUp'?-1:1)+phases.length)%phases.length
              switchTo(next)
              document.getElementById('phase-'+next)?.focus()
            }}>
            <span>{i+1}. {name}</span><small>{t('已备齐','Ready')} {ready} / {planned.length}</small>
          </button>
        })}
      </div>
    </div>
    <section className={css.phasePanel} role="tabpanel" id="phase-materials" aria-labelledby={'phase-'+phase}>
      <div className={css.phaseTitle}>
        <strong>{phaseName}</strong>
        <Button size="sm" onClick={()=>open('rename')}>{t('重命名','Rename')}</Button>
        <Button size="sm" variant="outline" onClick={()=>open(materials.length)}>{t('添加物料','Add material')}</Button>
      </div>
      <div className={css.materialFilters}>
        <Input type="search" placeholder={t('搜索物料、编号或位置','Find material, code or location')} value={query} onChange={ev=>search(ev.target.value)}/>
        <label><input type="checkbox" checked={onlySelected} onChange={ev=>filter(ev.target.checked)}/>{t('仅看已选','Selected only')}</label>
      </div>
      <div className={css.materialTable}>
        <table><thead><tr>
          <th>{t('选用','Use')}</th><th>{t('物料 / 编号','Material / Code')}</th>
          <th>{t('本阶段领取量','Phase quantity')}</th><th>{t('各阶段合计','Total planned')}</th>
          <th>{t('存放位置','Location')}</th><th>{t('备齐','Ready')}</th><th aria-label={t('操作','Actions')}/>
        </tr></thead>
        <tbody>{visible.map(({m,i,a})=><tr key={phase+'-'+i}>
          <td><input type="checkbox" aria-label={t('选用 ','Use ')+m.name} checked={!!a} onChange={()=>allocate(i,a?null:{qty:1,ready:false})}/></td>
          <td><strong>{m.name}</strong>{m.code&&<small>{m.code}</small>}</td>
          <td>{a?<label><input key={a.qty} aria-label={m.name+t('领取量',' quantity')} type="number" min="0" step="any" defaultValue={a.qty}
            onKeyDown={ev=>{if(ev.key==='Enter')ev.currentTarget.blur();if(ev.key==='Escape'){ev.currentTarget.value=String(a.qty);ev.currentTarget.blur()}}}
            onBlur={ev=>{
              const input=ev.currentTarget,qty=input.valueAsNumber
              if(!Number.isFinite(qty)||qty<=0){
                input.value=String(a.qty);notify(t('领取量须大于零，已恢复原值。','Enter a positive quantity. Previous value restored.'))
              }else if(qty!==a.qty)allocate(i,{qty,ready:false})
            }}/>{m.unit}</label>:'—'}</td>
          <td>{total(m)} {m.unit}</td><td>{m.locationText||'—'}</td>
          <td><input type="checkbox" aria-label={t('备齐 ','Ready ')+m.name} disabled={!a} checked={!!a?.ready} onChange={()=>a&&allocate(i,{...a,ready:!a.ready})}/></td>
          <td><Button size="sm" onClick={()=>open(i)}>{t('编辑','Edit')}</Button></td>
        </tr>)}</tbody></table>
        {!visible.length&&<p className={css.empty}>{onlySelected?t('本阶段没有匹配的已选物料','No matching selections'):t('没有匹配的物料','No matching materials')}</p>}
      </div>
      <small role="status">{message||t('勾选后填写本阶段领取量。修改数量后需重新确认备齐，不扣减库存。','Select items and enter quantities. Changes reset readiness. Stock is unchanged.')}</small>
    </section>
    {editor!==undefined&&<Modal open title={title} closeLabel={t('关闭','Close')} onClose={()=>open()} className={css.editDialog}>
      <form className={css.dialogForm} onSubmit={save}>
        <label>{phaseEditor?t('阶段名称','Phase name'):t('物料名称','Material name')}
          <Input name="name" required maxLength={80} defaultValue={editor==='rename'?phaseName:current?.name}/></label>
        {!phaseEditor&&<>
          <div className={css.fields}>
            <label>{t('物料编号','Code')}<Input name="code" defaultValue={current?.code}/></label>
            <label>{t('存放位置','Location')}<Input name="location" defaultValue={current?.locationText}/></label>
            <label>{phaseName} · {t('领取量','Quantity')}<Input type="number" name="qty" min="0" step="any" required defaultValue={allocation?.qty??1}/></label>
            <label>{t('单位','Unit')}<Input name="unit" required readOnly={!!current&&current.allocations.some((a,i)=>i!==phase&&!!a)} defaultValue={current?.unit}/></label>
          </div>
          <small>{t('保存后本阶段将选用该物料。名称、编号、位置和单位在各阶段共享。','Saving selects this item for the phase. Item details are shared across phases.')}</small>
        </>}
        {error&&<small role="alert">{error}</small>}
        <div className={css.dialogButtons}>
          {current&&!current.allocations.some((a,i)=>i!==phase&&!!a)&&<Button type="button" onClick={()=>{
            change({materials:materials.filter(m=>m!==current)},t('移除物料','Removed material')+' · '+current.name);open()
          }}>{t('移出清单','Remove')}</Button>}
          <Button type="button" onClick={()=>open()}>{t('取消','Cancel')}</Button>
          <Button variant="primary" type="submit">{t('保存','Save')}</Button>
        </div>
      </form>
    </Modal>}
  </div>
}
