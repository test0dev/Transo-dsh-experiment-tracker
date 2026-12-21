import type {ReactNode} from 'react'
import {SegmentedControl} from '@deepseek-ai/dsh-client-ui-primitives'
import css from './page.module.css'

export function Tabs({id,labels,value,onChange,children}:{id:string,labels:string[],value:number,onChange:(i:number)=>void,children:ReactNode}){
  return <>
    <SegmentedControl id={id} label={labels[value]!} className={css.tabs} value={String(value)}
      options={labels.map((label,i)=>({label,value:String(i)}))} onChange={v=>onChange(Number(v))}/>
    <div id={id+'-'+value+'-panel'} role="tabpanel" aria-labelledby={id+'-'+value}>{children}</div>
  </>
}
