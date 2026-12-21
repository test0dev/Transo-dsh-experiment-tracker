import type {FileActions} from './fileActions.ts'
import {FilePreview} from './FilePreview.tsx'
import {resultLabel} from './ProjectLifecycle.tsx'

import {useState,useRef,useEffect,useMemo} from 'react'
import {Button,Input,FileTypeIcon,IconFolderCloseRegular,IconChevronRightOutlineRegular} from '@deepseek-ai/dsh-client-ui-primitives'
import {active,currentResult,stamp,type Experiment,type Project} from './demo.ts'
import {basename,parentOf,remember,selectedDirectory,useDirectory,type Directory,type Entry} from './directory.ts'
import css from './files.module.css'

export function FolderPicker({label,select}:{label:string,select:(directory:Directory)=>void}){
  const input=useRef<HTMLInputElement>(null)
  return <>
    <input hidden type="file" ref={el=>{input.current=el;el?.setAttribute('webkitdirectory','')}} onChange={event=>{
      const files=event.target.files
      if(files?.length)select(selectedDirectory(files))
      event.target.value=''
    }}/>
    <Button type="button" variant="outline" size="sm" icon={<IconFolderCloseRegular size={16}/>} onClick={()=>input.current?.click()}>{label}</Button>
  </>
}

function bytes(n:number){
  const i=Math.min(4,Math.floor(Math.log(Math.max(1,n))/Math.log(1024)))
  return Number((n/1024**i).toFixed(1))+' '+['B','KB','MB','GB','TB'][i]
}

function ancestors(path:string){
  const parents=[]
  for(let p=parentOf(path);p;p=parentOf(p))parents.push(p)
  return parents
}

function Overview({project,rows,entries,zh,select}:{project:Project,rows:Experiment[],entries:Entry[],zh:boolean,select:(file:string)=>void}){
  const t=(cn:string,en:string)=>zh?cn:en
  const result=currentResult(project)
  const logs=rows.flatMap(row=>row.logs.map(log=>({log,row}))).sort((a,b)=>b.log.time-a.log.time)
  const stats=[
    [t('实验总数','Experiments'),rows.length],
    [t('进行中','Active'),rows.filter(active).length],
    [t('日志','Logs'),logs.length],
    [t('项目文件','Files'),entries.filter(e=>!e.folder).length]
  ] as const
  return <article className={css.overview}>
    <h2>{t('项目概览','Project overview')}</h2>
    <p>{project.intro||t('暂无项目描述','No project description')}</p>
    <div className={css.stats}>{stats.map(([label,count])=><div key={label}><small>{label}</small><b>{count}</b></div>)}</div>
    {result.conclusion&&<><h3>{resultLabel(result,zh)}</h3><p>{result.conclusion}</p></>}
    {result.files.map(path=><button className={css.link} key={path} title={path} onClick={()=>select(path)}><FileTypeIcon path={path} size={17}/>{basename(path)}</button>)}
    <h3>{t('近期动态','Recent activity')}</h3>
    {logs.slice(0,3).map(({log,row},i)=><div className={css.update} key={i}>
      <small>{stamp(log.time)}　{row.id} · {row.name}</small><span>{log.text}</span>
    </div>)}
    {!logs.length&&<small>{t('暂无实验日志','No experiment logs yet')}</small>}
  </article>
}

export function ProjectFiles({project,initial,onSelect,zh,rows,actions,beforeEdit,experiment,unlink}:{
  experiment?:Experiment,unlink?:(path:string)=>void
  actions:FileActions,beforeEdit:(path:string)=>void
  project:Project,initial?:string,onSelect:(path:string)=>void,zh:boolean,rows:Experiment[]
}){
  const t=(cn:string,en:string)=>zh?cn:en
  const {data,failed,reload,example}=useDirectory(project)
  const [expanded,expand]=useState(()=>new Set(experiment?experiment.files.flatMap(ancestors):ancestors(initial??'')))
  const [term,search]=useState('')
  const [busy,working]=useState(false)
  const [notice,notify]=useState('')
  const target=useRef<HTMLButtonElement>(null)
  const query=term.trim().toLowerCase()
  const children=useMemo(()=>{
    const tree=new Map<string,Entry[]>()
    const linked=experiment&&new Set(experiment.files.flatMap(path=>[path,...ancestors(path)]))
    const included=new Set<string>()
    if(query)for(const {path} of data?.entries??[]){
      if(!path.toLowerCase().includes(query))continue
      included.add(path)
      for(const p of ancestors(path))included.add(p)
    }
    for(const entry of data?.entries??[]){
      if(linked&&!linked.has(entry.path))continue
      if(query&&!included.has(entry.path))continue
      const parent=parentOf(entry.path)
      const list=tree.get(parent)??[]
      list.push(entry);tree.set(parent,list)
    }
    const collator=new Intl.Collator(zh?'zh':'en',{numeric:true})
    for(const list of tree.values())list.sort((a,b)=>Number(b.folder)-Number(a.folder)||collator.compare(a.path,b.path))
    return tree
  },[data,query,zh,experiment])
  useEffect(()=>{if(data&&initial)target.current?.scrollIntoView({block:'nearest'})},[data,initial])
  useEffect(()=>{
    if(!notice)return
    const timer=setTimeout(()=>notify(''),2200)
    return ()=>clearTimeout(timer)
  },[notice])
  function select(path:string){
    notify('');onSelect(path)
    if(path)expand(prev=>new Set([...prev,...ancestors(path)]))
  }
  function toggle(path:string){
    const next=new Set(expanded)
    if(next.has(path))next.delete(path)
    else next.add(path)
    expand(next)
  }
  async function copy(path:string){
    try{await navigator.clipboard.writeText(path);notify(t('已复制路径','Path copied'))}
    catch{notify(path)}
  }
  function branch(parent:string,depth=0):React.ReactNode{
    return children.get(parent)?.map(e=>{
      const open=query?true:expanded.has(e.path)
      return <div key={e.path}>
        <button className={css.node} title={e.path} ref={initial===e.path?target:undefined}
          style={{paddingLeft:8+depth*16}} aria-current={initial===e.path?'true':undefined}
          aria-expanded={e.folder?open:undefined} onClick={()=>{
            if(!e.folder)return select(e.path)
            if(query){search('');expand(new Set([...expanded,...ancestors(e.path),e.path]))}
            else toggle(e.path)
          }}>
          {e.folder?<><IconChevronRightOutlineRegular size={13}/><IconFolderCloseRegular size={17}/></>:<><i/><FileTypeIcon path={e.path} size={17}/></>}
          <span>{basename(e.path)}</span>
        </button>
        {e.folder&&open&&(children.has(e.path)?branch(e.path,depth+1):<small style={{paddingLeft:40+depth*16}}>{t('空目录','Empty')}</small>)}
      </div>
    })
  }
  const picker=<FolderPicker label={t('重新读取','Reload')} select={dir=>{
    if(dir.root!==project.path)return notify(t('请选择原项目根目录','Select the original folder'))
    remember(dir);notify('');reload()
  }}/>
  if(failed==='permission')return <div>{project.path} {picker}<small>{notice||t('请重新选择原目录以读取文件。','Reselect the original folder to access files.')}</small></div>
  if(failed)return <div role="alert">{t('无法读取项目目录','Directory unavailable')} <Button onClick={reload}>{t('重试','Retry')}</Button></div>
  if(!data)return <p>{t('正在读取目录…','Loading directory…')}</p>
  const {entries,root}=data
  async function openFolder(){
    try{if(await actions.openDirectory(root))return}catch(error){
      return notify(t('打开失败 · ','Open failed · ')+String(error).slice(0,180))
    }
    notify(t('无法打开文件夹，可复制根路径。','Cannot open folder. Copy the root path instead.'))
  }
  const markdown=!!initial&&/\.(md|markdown)$/i.test(initial)
  const needsWorkspace=markdown&&actions.needsWorkspace(root)
  async function edit(){
    if(!initial||busy)return
    working(true)
    beforeEdit(initial)
    try{
      const status=await actions.edit(root,initial,needsWorkspace)
      if(status==='opened')return
      beforeEdit('')
      if(status==='workspace-required')notify(t('工作区已变更，请重试。','Workspace changed. Try again.'))
      else notify(t('请检查 Markdown 编辑器是否已启用。','Check that Markdown Editor is enabled.'))
    }catch{
      beforeEdit('')
      notify(t('无法打开 Markdown 编辑器，请检查工作区和文件权限。','Cannot open Markdown Editor. Check workspace permissions.'))
    }finally{working(false)}
  }
  const heading=experiment?t('实验文件','Experiment files'):t('项目文件','Project files')
  const file=entries.find(e=>!e.folder&&e.path===initial)
  return <section className={css.library} onKeyDown={event=>{if(event.key==='Escape'&&initial)select('')}}>
    <div className={css.split} data-preview={!!initial}>
      <nav className={css.tree} aria-label={heading}>
        <div className={css.bar}><h2>{heading}</h2>
          <Button size="sm" onClick={openFolder}>{t('打开文件夹','Open folder')}</Button>
          {example?<Button size="sm" onClick={reload}>{t('刷新','Refresh')}</Button>:
          picker}
        </div>
        <div className={css.search}><Input type="search" placeholder={t('搜索文件或文件夹','Find files or folders')} value={term} onChange={e=>search(e.target.value)}/></div>
        <div className={css.nodes}>
          {branch('')}
          {!children.size&&<small>{query?t('没有匹配项','No matches'):t('空目录','Empty folder')}</small>}
        </div>
        <div className={css.foot}><span title={root}>{basename(root)}</span><Button size="sm" onClick={()=>copy(root)}>{t('复制根路径','Copy root path')}</Button></div>
      </nav>
      {initial?<aside className={css.preview} aria-label={t('文件预览','File preview')}>
        <div className={css.bar}>
          <div title={initial}><h2>{basename(initial)}</h2><small>{parentOf(initial)||t('根目录','Root')} {file&&' · '+bytes(file.size)}</small>
            {file&&<small title={new Date(file.modified).toISOString()}>{t('最后修改','Modified')} · {new Date(file.modified).toLocaleString(zh?'zh-CN':'en-US',{hour12:false})}</small>}
          </div>
          {file&&markdown&&<Button size="sm" variant="outline" disabled={busy} onClick={edit}>
            {needsWorkspace?t('添加工作区并编辑','Add workspace and edit'):t('编辑','Edit')}
          </Button>}
          {unlink&&<Button size="sm" onClick={()=>unlink(initial)}>{t('解除关联','Unlink')}</Button>}
          <Button size="sm" onClick={()=>copy(root+'/'+initial)}>{t('复制路径','Copy path')}</Button>
          <Button size="sm" variant="outline" onClick={()=>select('')}>{t('关闭','Close')}</Button>
        </div>
        {file?<FilePreview key={initial} entry={file} project={basename(project.path)} zh={zh}/>:t('未找到文件','File not found')}
      </aside>:experiment?<article className={css.overview}>
        <h2>{t('实验概览','Experiment overview')}</h2>
        <p>{experiment.plan||experiment.summary}</p>
        <div className={css.stats}>
          <div><small>{t('实验进度','Progress')}</small><b>{experiment.progress}%</b></div>
          <div><small>{t('日志','Logs')}</small><b>{experiment.logs.length}</b></div>
          <div><small>{t('图片','Log images')}</small><b>{experiment.logs.reduce((n,l)=>n+(l.pictures?.length??0),0)}</b></div>
          <div><small>{t('关联文件','Files')}</small><b>{experiment.files.length}</b></div>
        </div>
        {experiment.report&&<><h3>{t('报告','Report')}</h3><p>{experiment.report}</p></>}
        <h3>{t('关联文件','Linked files')}</h3>
        {experiment.files.map(path=><button key={path} className={css.link} title={path} onClick={()=>{search('');select(path)}}><FileTypeIcon path={path} size={17}/>{basename(path)}</button>)}
        {!experiment.files.length&&<p>{t('暂无关联文件，可从项目资料中选择。','Link a file from the project directory.')}</p>}
      </article>:<Overview {...{project,rows,entries,zh}} select={path=>{search('');select(path)}}/>}
    </div>
    {notice&&<small className={css.notice} role="status">{notice}</small>}
  </section>
}
