import { logSummary } from './logSummary.ts'
import { useLayoutEffect, useRef, useState } from 'react'
import { Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import {type Entry,type Experiment,type Picture} from './projectModel.ts'
import css from './page.module.css'

export function LogBody({entry,preview=false}:{entry:Entry,preview?:boolean}){
  const text=preview?logSummary(entry.text):entry.text
  return <>
    {text&&<p>{text}</p>}
    {entry.pictures?.map(({name,src},i)=><figure key={i}><img src={src} alt={name}/><figcaption>{name}</figcaption></figure>)}
  </>
}

export function LogReader({experiment,entry,close,zh}:{experiment:Experiment,entry:Entry,close:()=>void,zh:boolean}){
  return <Modal open title={experiment.name+' · '+(zh?'实验日志':'Logs')} closeLabel={zh?'关闭':'Close'} onClose={close} className={css.reader}>
    <LogTimeline entries={experiment.logs} entry={entry} zh={zh}/>
  </Modal>
}

export function LogTimeline({entries,entry,zh,zoom,label,full=false}:{
  entries:Entry[],entry?:Entry,zh:boolean,zoom?:(pic:Picture)=>void,label?:string,full?:boolean
}){
  const box=useRef<HTMLDivElement>(null)
  const anchor=useRef<HTMLElement>(null)
  const [highlight,setHighlight]=useState(true)
  useLayoutEffect(()=>{
    const scroll=box.current, target=anchor.current
    if(!scroll||!target)return
    let alignedTop=0
    let reading=false
    setHighlight(true)
    // Leave enough space to start at the last entry, even as earlier images load.
    const align=()=>{
      if(reading)return
      const last=scroll.lastElementChild as HTMLElement
      const offset=target.offsetTop
      scroll.style.paddingBottom=Math.max(0,offset+scroll.clientHeight-last.offsetTop-last.offsetHeight)+'px'
      scroll.scrollTop=offset
      alignedTop=scroll.scrollTop
    }
    const observer=new ResizeObserver(align)
    const timer=setTimeout(()=>setHighlight(false),2200)
    function onScroll(){
      // The initial jump also dispatches a scroll event.
      if(!scroll||Math.abs(scroll.scrollTop-alignedTop)<1)return
      reading=true
      observer.disconnect()
      clearTimeout(timer)
      setHighlight(false)
      scroll.removeEventListener('scroll',onScroll)
    }
    align()
    observer.observe(scroll)
    for(const record of scroll.children)observer.observe(record)
    scroll.addEventListener('scroll',onScroll)
    return ()=>{
      clearTimeout(timer)
      observer.disconnect()
      scroll.style.paddingBottom=''
      scroll.removeEventListener('scroll',onScroll)
    }
  },[entry])
  const day=new Intl.DateTimeFormat(zh?'zh-CN':'en-GB',{month:'short',day:'numeric'})
  const clock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit'})
  return <div className={css.readerBody+(full?' '+css.fullTimeline:'')} ref={box} tabIndex={0} role="region" aria-label={label??(zh?'日志时间线':'Log timeline')}>
      {entries.slice().sort((a,b)=>b.time-a.time).map((log,i)=>
        <article key={log.time+'-'+i} className={css.logEntry} ref={log===entry?anchor:null} data-selected={highlight&&log===entry}>
          <time dateTime={new Date(log.time).toISOString()} title={new Date(log.time).toLocaleString(zh?'zh-CN':'en-GB')}>
            <span>{day.format(log.time)}</span>{clock.format(log.time)}
          </time>
          <div className={css.record}>{zoom?<>{log.text&&<p>{log.text}</p>}
            {!!log.pictures?.length&&<div className={css.thumbs}>{log.pictures.map((pic,index)=>
              <figure key={index}><button className={css.zoom} aria-label={(zh?'放大图片 ':'Enlarge ')+pic.name} onClick={()=>zoom(pic)}>
                <img src={pic.src} alt={pic.name}/>
              </button><figcaption>{pic.name}</figcaption></figure>)}</div>}</>:<LogBody entry={log}/>}</div>
        </article>)}
    </div>
}
