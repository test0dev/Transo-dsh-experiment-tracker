import { logSummary } from './logSummary.ts'
import { recordSummary } from './RecordMarkdown.tsx'
import {useState,type CSSProperties,type ComponentType,type PropsWithChildren} from 'react'
import * as Primitives from '@deepseek-ai/dsh-client-ui-primitives'
import {Button, IconChevronLeftOutlineRegular, IconChevronRightOutlineRegular} from '@deepseek-ai/dsh-client-ui-primitives'
import {DAY,calendarDay,date,today,match,type Experiment,type Entry} from './projectModel.ts'
import {ExperimentStatus,experimentTone} from './ExperimentStatus.tsx'
import {LogBody,LogReader} from './LogReader.tsx'
import css from './page.module.css'

// The desktop host supports grouped previews ahead of the published rc.2 types.
const {HoverCardGroup = 'div'} = Primitives as typeof Primitives & {
  HoverCardGroup?: ComponentType<PropsWithChildren<{className?:string}>>
}
const HoverCard = Primitives.HoverCard as ComponentType<Parameters<typeof Primitives.HoverCard>[0] & {grouped?:boolean}>

export function Gantt({all,rows,open,labels,zh,query}:{query:string,rows:Experiment[],all:Experiment[],open:(e:Experiment)=>void,labels:string[],zh:boolean}){
  const now=today()
  const [reader,setReader]=useState<{experiment:Experiment,entry:Entry}>()
  const [week,setWeek]=useState<number|null>(null)
  const dates=all.flatMap(e=>[
    ...(e.start&&e.end?[Date.parse(e.start.slice(0,10)),Date.parse(e.end.slice(0,10))]:[]),
    ...e.logs.slice(0,3).map(log=>calendarDay(log.time)),
  ])
  const first=Math.min(now,...dates)
  const last=Math.max(now,...dates)
  const fullLength=Math.max(7,(last-first)/DAY+1)
  // Very long plans use paged weeks to bound the number of rendered day cells.
  const paged=fullLength>62
  const focus=week??(paged?now-3*DAY:null)
  const origin=focus??first
  const days=focus===null?fullLength:7
  const end=origin+days*DAY
  const offset=(time:number)=>100*(time-origin)/(days*DAY)
  const md=(time:number)=>date(time).slice(5).replace('-','/')
  const visible=Array.from({length:days},(_,i)=>origin+i*DAY)
  const t=(cn:string,en:string)=>zh?cn:en
  const move=(n:number)=>setWeek((focus??now-3*DAY)+n*7*DAY)
  return <>
    <div className={css.toolbar}>
      <strong>{rows.length} {t('项实验 · 最近更新优先','experiments · latest first')}</strong>
      <small className={css.legend}><i/>{t('计划周期','Plan')}<i/>{t('完成比例','Progress')}</small>
      <div className={css.dateTools}>
        {!paged&&<Button size="sm" variant={week===null?'primary':'ghost'} onClick={()=>setWeek(null)}>{t('全周期','All')}</Button>}
        <Button size="sm" variant={focus!==null?'primary':'ghost'} onClick={()=>move(0)}>{t('七天','7 days')}</Button>
        {focus!==null&&<>
          <Button size="sm" aria-label={t('前七天','Previous week')} icon={<IconChevronLeftOutlineRegular size={15}/>} onClick={()=>move(-1)}/>
          <Button size="sm" onClick={()=>setWeek(now-3*DAY)}>{t('今天','Today')}</Button>
          <Button size="sm" aria-label={t('后七天','Next week')} icon={<IconChevronRightOutlineRegular size={15}/>} onClick={()=>move(1)}/>
        </>}
      </div>
    </div>
    <HoverCardGroup className={css.chart} key={origin+'-'+days}>
      <div className={css.grid} style={{'--days':days,'--min':(days*32+350)+'px'} as CSSProperties}>
        <div className={css.scale}>
          <span>{t('实验编号 / 名称','ID / Experiment')}</span>
          <div className={css.axis}>{visible.map(d=>
            <button key={d} onClick={()=>setWeek(d-3*DAY)} title={date(d)} data-today={d===now}>
              <small>{d===now?t('今天','Today'):d===origin||date(d).endsWith('-01')?date(d).slice(5,7)+t('月','/'):''}</small>
              {date(d).slice(8)}
            </button>)}</div>
          <span>{t('进度','Done')}</span>
        </div>
        {rows.map(e=>{
          const hit=query.trim()&&match(e,query)?.[0]
          const logs=e.logs.slice().sort((a,b)=>b.time-a.time).slice(0,3)
          const a=Date.parse(e.start.slice(0,10)), b=Date.parse(e.end.slice(0,10))+DAY
          const from=e.start.includes('T')?Date.parse(e.start+'Z'):a
          const until=e.end.includes('T')?Date.parse(e.end+'Z'):b
          const left=Math.max(origin,from), right=Math.min(end,until)
          const filled=Math.max(0,Math.min(100,100*(from+(until-from)*e.progress/100-left)/(right-left)))
          return <div className={css.ganttRow} key={e.id} data-status={experimentTone(e.status)}>
            <button type="button" className={css.identity} onClick={()=>open(e)}>
              <span className={css.meta}><span>{e.code??e.id}</span><ExperimentStatus status={e.status} labels={labels}/></span>
              <strong>{e.name}</strong>
              {e.summary&&<small>{recordSummary(e.summary)}</small>}
              {hit&&![e.code??e.id,e.name,e.summary].includes(hit)&&<small className={css.hit}>{t('匹配','Match')} · {recordSummary(logSummary(hit))}</small>}
            </button>
            <div className={css.plot}>
              {visible.map(d=><div key={d} className={css.day} data-today={d===now} data-planned={d+DAY>from&&d<until}>
                {logs.filter(log=>calendarDay(log.time)===d).map((log,i)=>{
                  const content=recordSummary(logSummary(log.text,e.code))
                  const label=content||log.pictures?.[0]?.name||t('日志','Log')
                  return <HoverCard key={log.time+'-'+i} inline grouped openDelayMs={220} disabled={!!reader}
                    content={<article className={css.record+' '+css.logPreview}><LogBody entry={log} preview/></article>}
                    anchor={<button type="button" className={css.chip}
                    aria-label={label}
                    onClick={()=>setReader({experiment:e,entry:log})}>
                    {log.pictures?.length?<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><rect x="1.5" y="2" width="13" height="12" rx="2"/><circle cx="5" cy="5.5" r="1"/><path d="m2 12 4-4 2 2 3-3 3 4"/></svg>:<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><rect x="2" y="1" width="12" height="14" rx="2"/><path d="M5 5h6M5 8h6M5 11h4"/></svg>}
                    <span>{label}</span>
                  </button>}/>
                })}
              </div>)}
              {right>left&&<span className={css.range} style={{left:offset(left)+'%',width:offset(right)-offset(left)+'%'}}>
                <i style={{width:filled+'%'}}/></span>}
            </div>
            <span className={css.percent} title={[e.start,e.end].map(x=>x.replace('T',' ')).join(' – ')}>{e.progress}%<small>{e.start?md(a)+' – '+md(b-DAY):t('未排期','Unscheduled')}</small></span>
          </div>
        })}
      </div>
    </HoverCardGroup>
    {reader&&<LogReader {...reader} zh={zh} close={()=>setReader(undefined)}/>}
  </>
}

