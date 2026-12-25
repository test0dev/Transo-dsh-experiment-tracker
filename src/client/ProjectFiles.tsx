import {ancestors,fileTree} from './fileTree.ts'
import {DesignFigures} from './templates/Detail.tsx'
import {resolveDesigns} from './templates/designLink.ts'
import {documentPath,experimentDocuments,planPath,sopPath} from '../data/experimentDocuments.ts'
import {save} from './saveFile.ts'
import { logSummary } from './logSummary.ts'
import { RecordMarkdown, recordSummary } from './RecordMarkdown.tsx'
import {fileLabel} from './directory.ts'
import {DesignFileIcon as FileTypeIcon} from './design/DesignFileIcon.tsx'
import {isMarkdownFile,type FileActions} from './fileActions.ts'
import {FilePreview} from './FilePreview.tsx'
import {resultLabel} from './ProjectLifecycle.tsx'

import {useState,useRef,useEffect,useMemo} from 'react'
import {Button,Input,Tooltip,IconFolderOpenOutlineRegular,IconRefreshOutlineRegular,IconFolderCloseRegular,IconChevronRightOutlineRegular} from '@deepseek-ai/dsh-client-ui-primitives'
import {active,currentResult,type Experiment,type Project} from './demo.ts'
import {basename,parentOf,remember,selectedDirectory,useDirectory,type Directory,type Entry} from './directory.ts'
import css from './files.module.css'

function FileAction({label,children,onClick}:{label:string,children:React.ReactNode,onClick:()=>void}){
  return <Tooltip label={label} side="top">
    <Button type="button" variant="toolbar" size="sm" className={css.fileAction} aria-label={label} onClick={onClick}>{children}</Button>
  </Tooltip>
}

function FolderPicker({label,select}:{label:string,select:(directory:Directory)=>void}){
  const input=useRef<HTMLInputElement>(null)
  return <>
    <input hidden type="file" ref={el=>{input.current=el;el?.setAttribute('webkitdirectory','')}} onChange={event=>{
      const files=event.target.files
      if(files?.length)select(selectedDirectory(files))
      event.target.value=''
    }}/>
    <Button type="button" variant="outline" size="sm" onClick={()=>input.current?.click()}>{label}</Button>
  </>
}

function bytes(n:number){
  const i=Math.min(4,Math.floor(Math.log(Math.max(1,n))/Math.log(1024)))
  return Number((n/1024**i).toFixed(1))+' '+['B','KB','MB','GB','TB'][i]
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
    <RecordMarkdown text={project.intro||t('暂无项目描述','No project description')} zh={zh}/>
    <div className={css.stats}>{stats.map(([label,count])=><div key={label}><small>{label}</small><b>{count}</b></div>)}</div>
    {result.conclusion&&<><h3>{resultLabel(result,zh)}</h3><RecordMarkdown text={result.conclusion} zh={zh}/></>}
    {result.files.map(path=><button className={css.link} key={path} title={path} onClick={()=>select(path)}><FileTypeIcon path={path} size={17}/>{basename(path)}</button>)}
    <h3>{t('近期动态','Recent activity')}</h3>
    {logs.slice(0,3).map(({log,row},i)=><div className={css.update} key={i}>
      <small>{row.code??row.id} · {row.name}</small><span>{recordSummary(logSummary(log.text,row.code))||log.pictures?.[0]?.name}</span>
    </div>)}
    {!logs.length&&<small>{t('暂无实验日志','No experiment logs yet')}</small>}
  </article>
}

export function ProjectFiles({project,initial,onSelect,zh,rows,actions,beforeEdit,experiment,unlink,editPlan,openSop,openReport}:{
  editPlan?:()=>void,openSop?:()=>void,openReport?:()=>void
  experiment?:Experiment,unlink?:(path:string)=>void
  actions:FileActions,beforeEdit:(path:string)=>void
  project:Project,initial?:string,onSelect:(path:string)=>void,zh:boolean,rows:Experiment[]
}){
  const t=(cn:string,en:string)=>zh?cn:en
  const {data:directory,failed,reload,example,linkedFiles}=useDirectory(project,experiment)
  const documents=useMemo(()=>experiment?experimentDocuments(experiment,zh):[],[experiment,zh])
  const documentFile=documents.find(doc=>documentPath(experiment?.code,doc.path)===initial)
  const body=documentFile?.path===sopPath?experiment?.sop?.body:undefined
  const figures=body&&(body.designRef||body.designs?.length)?resolveDesigns(body,[],zh).figures:[]
  const data=useMemo(()=>directory??(experiment?{root:project.path,entries:[]}:undefined),[directory,experiment,project.path])
  const [expanded,expand]=useState(()=>new Set([initial??'',...linkedFiles,...documents.map(doc=>documentPath(experiment?.code,doc.path))].flatMap(ancestors)))
  const [term,search]=useState('')
  const [busy,working]=useState(false)
  const [notice,notify]=useState('')
  const target=useRef<HTMLButtonElement>(null)
  const query=term.trim().toLowerCase()
  const folder=experiment?.code&&/^[A-Z]{4}-\d{4}$/.test(experiment.code)?'experiments/'+experiment.code:''
  const scope=folder&&(project.workspaceId||data?.entries.some(e=>e.path.startsWith(folder+'/')))?folder:''
  const treeRoot=scope?project.path+'/'+scope:project.path
  const relative=(path:string)=>scope&&path.startsWith(scope+'/')?path.slice(scope.length+1):path
  const {tree:children,references}=useMemo(()=>fileTree(data?.entries??[],scope,experiment?linkedFiles:undefined,query,zh),
    [data,scope,experiment,linkedFiles,query,zh])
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
        <button className={css.node} title={relative(e.path)} ref={initial===e.path?target:undefined}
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
  const picker=<FolderPicker label={t('选择项目目录','Select project folder')} select={dir=>{
    if(dir.root!==project.path)return notify(t('请选择原项目根目录','Select the original folder'))
    remember(dir)
    notify('');reload()
  }}/>
  if(!experiment&&!project.path)return <small>{t('此项目未关联本地目录。','No local folder linked to this project.')}</small>
  if(!experiment&&failed==='permission')return <div>{project.path} {picker}<small>{notice||t('请重新选择原目录以读取文件。','Reselect the original folder to access files.')}</small></div>
  if(!experiment&&failed)return <div role="alert">{t('无法读取项目目录','Directory unavailable')} <Button onClick={reload}>{t('重试','Retry')}</Button></div>
  if(!data)return <p>{t('正在读取目录…','Loading directory…')}</p>
  const {entries,root}=data
  async function openFolder(){
    try{if(await actions.openDirectory(treeRoot))return}catch(error){
      return notify(t('打开失败 · ','Open failed · ')+String(error).slice(0,180))
    }
    notify(t('无法打开文件夹，可复制根路径。','Cannot open folder. Copy the root path instead.'))
  }
  const markdown=!documentFile&&!!initial&&isMarkdownFile(initial)&&!/^experiments\/[A-Z]{4}-\d{4}\/(plan|sop)\.md$/.test(initial)
  const needsWorkspace=markdown&&actions.needsWorkspace(root,project.workspaceId)
  async function edit(){
    if(!initial||busy)return
    working(true)
    beforeEdit(initial)
    try{
      const status=await actions.edit(root,initial,needsWorkspace,project.workspaceId)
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
          <div className={css.fileActions}>
            <FileAction label={t('打开文件夹','Open folder')} onClick={openFolder}><IconFolderOpenOutlineRegular size={17}/></FileAction>
            {(example||project.workspaceId)&&<FileAction label={t('刷新文件列表','Refresh file list')} onClick={reload}><IconRefreshOutlineRegular size={17}/></FileAction>}
          </div>
        </div>
        <div className={css.search}><Input type="search" placeholder={t('搜索文件或文件夹','Find files or folders')} value={term} onChange={e=>search(e.target.value)}/></div>
        <div className={css.nodes}>
          {branch(scope)}
          {!!references.length&&<>
            <h3 className={css.references}>{t('外部引用','Referenced files')}</h3>
            {references.map(path=><button key={path} className={css.node} title={path}
              ref={initial===path?target:undefined} aria-current={initial===path?'true':undefined} onClick={()=>select(path)}>
              <FileTypeIcon path={path} size={17}/><span>{fileLabel(path,experiment?.code,zh)}{basename(path)}</span>
            </button>)}
          </>}
          {!children.size&&!references.length&&<small>{query?t('没有匹配项','No matches'):t('空目录','Empty folder')}</small>}
        </div>
        <div className={css.foot}><span title={treeRoot}>{basename(treeRoot)}</span><Button size="sm" onClick={()=>copy(treeRoot)}>{t('复制根路径','Copy root path')}</Button></div>
      </nav>
      {initial?<aside className={css.preview} aria-label={t('文件预览','File preview')}>
        {documentFile?<>
          <div className={css.bar}>
            <div><h2>{file?basename(file.path):documentFile.name}</h2><small>{file?(parentOf(relative(file.path))||experiment?.code||t('根目录','Root'))+' · ':t('本地文件不可用，显示记录快照 · ','Local file unavailable, showing snapshot · ')}{file?.divergent?t('文件与实验记录不一致，当前显示磁盘内容','File differs from the record. Showing disk contents.'):documentFile.path===planPath?t('实验记录','Experiment record'):t('关联时的 SOP 快照','Pinned SOP snapshot')}</small></div>
            {documentFile.path===planPath
              ?<Button size="sm" variant="outline" onClick={editPlan}>{t('编辑方案','Edit protocol')}</Button>
              :openSop&&<Button size="sm" variant="outline" onClick={openSop}>{t('查看源模板','View source template')}</Button>}
            {file&&<Button size="sm" onClick={()=>copy(root+'/'+file.path)}>{t('复制路径','Copy path')}</Button>}
            <Button size="sm" onClick={()=>save(file?.file??new Blob([documentFile.text],{type:'text/markdown;charset=utf-8'}),documentFile.name,'md')}>{t('下载','Download')}</Button>
            <Button size="sm" variant="outline" onClick={()=>select('')}>{t('关闭','Close')}</Button>
          </div>
          {file?<FilePreview key={initial} entry={file} project={basename(project.path)} zh={zh} document={!file.divergent}>
            {!file.divergent&&<DesignFigures figures={figures} zh={zh}/>}
          </FilePreview>:<div className={css.body} key={initial}><RecordMarkdown text={documentFile.text} zh={zh}/>
            <DesignFigures figures={figures} zh={zh}/>
          </div>}
        </>:<>
        <div className={css.bar}>
          <div title={initial}><h2>{basename(initial)}</h2><small>{parentOf(relative(initial))||t('根目录','Root')} {file&&' · '+bytes(file.size)}</small>
            {file&&<small title={new Date(file.modified).toISOString()}>{t('最后修改','Modified')} · {new Date(file.modified).toLocaleString(zh?'zh-CN':'en-US',{hour12:false})}</small>}
          </div>
          {file&&markdown&&<Button size="sm" variant="outline" disabled={busy} onClick={edit}>
            {needsWorkspace?t('添加工作区并编辑','Add workspace and edit'):t('编辑','Edit')}
          </Button>}
          {unlink&&experiment?.files.includes(initial)&&<Button size="sm" onClick={()=>unlink(initial)}>{t('解除关联','Unlink')}</Button>}
          <Button size="sm" onClick={()=>copy(root+'/'+initial)}>{t('复制路径','Copy path')}</Button>
          <Button size="sm" variant="outline" onClick={()=>select('')}>{t('关闭','Close')}</Button>
        </div>
        {file?<FilePreview key={initial} entry={file} project={basename(project.path)} zh={zh}/>:
          failed?t('请重新读取项目目录以访问此文件。','Reload the project directory to access this file.'):t('未找到文件','File not found')}
        </>}
      </aside>:experiment?<article className={css.overview}>
        <h2>{t('实验概览','Experiment overview')}</h2>
        <p>{recordSummary(experiment.goal||experiment.plan||experiment.summary).slice(0,160)}</p>
        <div className={css.stats}>
          <div><small>{t('实验进度','Progress')}</small><b>{experiment.progress}%</b></div>
          <div><small>{t('日志','Logs')}</small><b>{experiment.logs.length}</b></div>
          <div><small>{t('图片','Log images')}</small><b>{experiment.logs.reduce((n,l)=>n+(l.pictures?.length??0),0)}</b></div>
          <div><small>{t('关联文件','Files')}</small><b>{linkedFiles.length}</b></div>
        </div>
        {experiment.report&&<Button size="sm" variant="outline" onClick={openReport}>{t('查看报告','View report')}</Button>}
        <h3>{t('关联文件','Linked files')}</h3>
        {linkedFiles.map(path=><button key={path} className={css.link} title={path} onClick={()=>{search('');select(path)}}><FileTypeIcon path={path} size={17}/>{fileLabel(path,experiment?.code,zh)}{basename(path)}</button>)}
        {!linkedFiles.length&&<p>{t('暂无关联文件，可从项目资料中选择。','Link a file from the project directory.')}</p>}
      </article>:<Overview {...{project,rows,entries,zh}} select={path=>{search('');select(path)}}/>}
    </div>
    {notice&&<small className={css.notice} role="status">{notice}</small>}
  </section>
}
