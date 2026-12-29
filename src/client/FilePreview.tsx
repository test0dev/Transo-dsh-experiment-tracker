import {projectFile} from '../data/database.ts'
import {IconInfoOutlineRegular,Tooltip} from '@deepseek-ai/dsh-client-ui-primitives'
import { RecordMarkdown } from './RecordMarkdown.tsx'
import {fingerprint} from './fingerprint.ts'
import {useEffect,useState} from 'react'
import type {Entry} from './directory.ts'
import {DesignPreview} from './design/DesignPreview.tsx'
import {isDesignFile} from '../data/designFile.ts'
import css from './files.module.css'

// Read a bounded sample, preserving delimiters and line breaks inside quoted cells.
export function parseTable(text:string,delimiter:string){
  const rows:string[][]=[]
  let row:string[]=[],value='',quoted=false
  for(let i=0;i<=text.length&&rows.length<201;i++){
    const c=text[i]
    if(c==='"'){
      if(quoted&&text[i+1]==='"'){value+='"';i++}
      else quoted=!quoted
    }else if(c===undefined||(!quoted&&(c==='\n'||c==='\r'||c===delimiter))){
      if(row.length<40)row.push(value)
      value=''
      if(c!==delimiter){
        if(row.length>1||row[0])rows.push(row)
        row=[]
        if(c==='\r'&&text[i+1]==='\n')i++
      }
    }else value+=c
  }
  return rows
}

const images:Record<string,string>={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',bmp:'image/bmp'}
const texts=['md','markdown','txt','log','csv','tsv','json','yaml','yml','xml','py','r','js','ts','html','css']
function PreviewBody({entry,zh,blob,document}:{entry:Entry,blob:Blob,zh:boolean,document?:boolean}){
  const t=(cn:string,en:string)=>zh?cn:en
  const ext=entry.path.split('.').at(-1)!.toLowerCase()
  const mime=Object.hasOwn(images,ext)?images[ext]:undefined
  const supported=mime||texts.includes(ext)||isDesignFile(entry.path)
  const large=entry.size>(mime?16:2)*1024*1024
  const [content,set]=useState<string>()
  const [failed,fail]=useState(false)
  const [zoom,toggle]=useState(false)
  useEffect(()=>{
    if(!supported||large)return
    const controller=new AbortController()
    let url:string|undefined
    async function load(){
      if(mime){
        if(controller.signal.aborted)return
        url=URL.createObjectURL(blob.slice(0,blob.size,mime))
        set(url)
      }else{
        const text=await blob.text()
        if(!controller.signal.aborted)set(text)
      }
    }
    load().catch(()=>{if(!controller.signal.aborted)fail(true)})
    return ()=>{controller.abort();if(url)URL.revokeObjectURL(url)}
  },[blob,mime,supported,large])
  if(!supported||large)return <p>{large?t('文件过大，无法预览。','Too large to preview.'):t('暂不支持此格式。','Unsupported format.')} {t('可复制路径在本机打开。','Copy the path to open locally.')}</p>
  if(failed)return <p role="alert">{t('无法读取文件，请刷新目录后重试。','Cannot read file. Refresh the folder to retry.')}</p>
  if(content===undefined)return <p>{t('正在加载…','Loading…')}</p>
  if(!content)return <p>{t('空文件','Empty file')}</p>
  if(isDesignFile(entry.path))return <DesignPreview resourceAddress={entry.path} zh={zh} content={{data:new TextEncoder().encode(content)}}/>
  if(mime)return <button className={css.image} aria-pressed={zoom} title={t('切换原始尺寸','Toggle actual size')} onClick={()=>toggle(!zoom)}>
    <img src={content} alt={entry.path} onError={()=>fail(true)}/></button>
  if(ext==='csv'||ext==='tsv'){
    const rows=parseTable(content,ext==='csv'?',':'\t')
    return <><small>{t('最多展示前 200 行数据、40 列','Preview up to 200 rows and 40 columns')}</small>
      <table><tbody>{rows.map((row,i)=><tr key={i}>{row.map((v,j)=>i?<td key={j}>{v}</td>:<th key={j}>{v}</th>)}</tr>)}</tbody></table></>
  }
  if(document||(ext==='md'||ext==='markdown')&&!content.includes('![')&&content.length<200000)
    return <RecordMarkdown text={content} zh={zh}/>
  return <pre>{content}</pre>
}

function bytes(n:number){
  const i=Math.min(4,Math.floor(Math.log(Math.max(1,n))/Math.log(1024)))
  return Number((n/1024**i).toFixed(1))+' '+['B','KB','MB','GB','TB'][i]
}

export function FilePreview({entry,project,zh,children,document,infoOpen}:{entry:Entry,infoOpen:boolean,project:string,zh:boolean,children?:React.ReactNode,document?:boolean}){
  const t=(cn:string,en:string)=>zh?cn:en
  const [loaded,set]=useState<{entry:Entry,blob:Blob}>()
  const [digest,show]=useState<{entry:Entry,hash:string|null}>()
  const [failed,fail]=useState<Entry>()
  useEffect(()=>{
    const controller=new AbortController()
    const {signal}=controller
    async function read(){
      let blob:Blob|undefined=entry.file
      if(!blob && entry.projectId)blob=await projectFile(entry.projectId,entry.path,signal)
      if(!blob){
        const params=new URLSearchParams({project,file:entry.path})
        const response=await fetch('/api/transo-experiment-tracker/example?'+params,{signal})
        if(!response.ok)throw Error()
        blob=await response.blob()
      }
      signal.throwIfAborted()
      if(blob.size!==entry.size)throw Error()
      set({entry,blob})
    }
    read().catch(()=>{if(!signal.aborted)fail(entry)})
    return ()=>controller.abort()
  },[entry,project])
  useEffect(()=>{
    if(!infoOpen||loaded?.entry!==entry||digest?.entry===entry)return
    const controller=new AbortController()
    const {signal}=controller
    fingerprint(loaded.blob,entry.modified,signal).then(hash=>{
      if(!signal.aborted)show({entry,hash})
    }).catch(()=>{if(!signal.aborted)show({entry,hash:null})})
    return ()=>controller.abort()
  },[infoOpen,entry,loaded,digest])
  const iso=new Date(entry.modified).toISOString()
  const rule=t('SHA-256（文件原始字节 + 最后修改时间，UTC、UTF-8 编码）','SHA-256(file bytes + last modified time in UTC, UTF-8)')+' · '+iso
  const hash=digest?.entry===entry?digest.hash:undefined
  return <>
    {infoOpen&&<div className={css.meta}>
      <div>{entry.path} · {bytes(entry.size)}</div>
      <div title={iso}>{t('最后修改','Modified')} · {new Date(entry.modified).toLocaleString(zh?'zh-CN':'en-US',{hour12:false})}</div>
      <div><span>SHA-256</span><code>{hash??(hash===null||failed===entry?t('计算失败','Unavailable'):t('计算中…','Computing…'))}</code>
        <Tooltip label={rule} side="top">
          <span className={css.hashInfo} tabIndex={0} role="img" aria-label={rule}><IconInfoOutlineRegular size={15}/></span>
        </Tooltip>
      </div>
    </div>}
    <div className={css.body}>
      {loaded?.entry===entry?<PreviewBody key={entry.modified} entry={entry} zh={zh} blob={loaded.blob} document={document}/>:failed===entry?
        <p role="alert">{t('无法读取文件，请重新读取项目目录。','Unable to read file. Reload the project folder.')}</p>:t('加载中…','Loading…')}
      {children}
    </div>
  </>
}
