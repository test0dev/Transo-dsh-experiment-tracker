import {documentPaths} from '../data/experimentDocuments.ts'
import {projectOutputs} from '../data/database.ts'
import {stores} from '../data/storage.ts'
import {load} from './design/model.ts'
import {encodeDesign} from '../data/designFile.ts'
import {useMemo} from 'react'
import type { Entry, Directory } from '../data/local.ts'
export type { Entry, Directory } from '../data/local.ts'
import {useEffect,useState} from 'react'
import type {Experiment,Project} from './demo.ts'

import {parentOf} from './fileTree.ts'
export {parentOf}
export const basename=(path:string)=>path.slice(path.lastIndexOf('/')+1)
export function fileLabel(path:string,code:string|undefined,zh:boolean){
  const [,source,folder]=/^experiments\/([A-Z]{4}-\d{4})\/(raw|analysis|designs)\//.exec(path)??[]
  if(!source)return ''
  const type=folder==='raw'?(zh?'原始数据':'Raw'):folder==='analysis'?(zh?'分析':'Analysis'):(zh?'设计':'Design')
  return (code&&code!==source?source+' · ':'')+type+' · '
}
const local=new Map<string,Directory>()
const desktop=globalThis as typeof globalThis & {
  __DSH_HOST_PATHS__?:{pathFor(file:File):string}
}

export function selectedDirectory(files:FileList):Directory{
  const first=files[0]
  if(!first)throw Error('empty')
  const top=first.webkitRelativePath.split('/')[0]!
  const absolute=desktop.__DSH_HOST_PATHS__?.pathFor(first).replaceAll('\\','/')
  const root=absolute?.slice(0,-first.webkitRelativePath.slice(top.length).length)||top
  const entries:Entry[]=[]
  const folders=new Set<string>()
  for(const file of files){
    const path=file.webkitRelativePath.slice(top.length+1)
    if(!path||path.split('/').some(part=>part.startsWith('.')||part==='node_modules'))continue
    for(let dir=parentOf(path);dir&&!folders.has(dir);dir=parentOf(dir)){
      folders.add(dir)
      entries.push({path:dir,folder:true,size:0,modified:0})
    }
    entries.push({path,folder:false,size:file.size,modified:file.lastModified,file})
  }
  return {root,entries}
}
export function remember(dir:Directory){local.set(dir.root,dir)}

export function forgetFiles(root:string, paths:string[]){
  const dir=local.get(root)
  if(dir && paths.length)remember({...dir,entries:dir.entries.filter(item=>!paths.includes(item.path))})
}

export function useDirectory(project:Project, experiment?:Experiment){
  const [outputs,setOutputs]=useState<Entry[]>([])
  const links=experiment?.files.join('\n')
  const [version,refresh]=useState(0)
  useEffect(()=>{
    let active=true
    setOutputs([])
    if(project.workspaceId)void projectOutputs(project.id).then(rows=>{
      if(active)setOutputs(rows.map(({path,text,modified,divergent})=>{
        const file=new File([text],basename(path))
        return {path,folder:false,size:file.size,modified,file,divergent}
      }))
    }).catch(()=>{ /* Legacy hosts still support locally selected directories. */ })
    return ()=>{active=false}
  },[project.id,project.workspaceId,project.updated,links,experiment?.updated,version])
  const [data,set]=useState<Directory>()
  const [failed,fail]=useState('')
  useEffect(()=>{
    const controller=new AbortController()
    fail('')
    const cached=local.get(project.path)
    if(cached){set(cached);return}
    if(!project.path.startsWith('examples/')){set(undefined);fail('permission');return}
    const slug=project.path.split('/').at(-1)!
    fetch('/api/transo-experiment-tracker/example?project='+encodeURIComponent(slug),{signal:controller.signal})
      .then(async r=>{if(!r.ok)throw Error(String(r.status));return await r.json() as Directory})
      .then(value=>{if(!controller.signal.aborted)set(value)})
      .catch(err=>{if(!controller.signal.aborted)fail(String(err).slice(0,90))})
    return ()=>controller.abort()
  },[project.path,version])
  let raw:string|null=null
  try {if(project.workspaceId)raw=stores.designs.raw()}catch{/* Keep other project files available during migration. */}
  const directory=useMemo(()=>{
    if(!raw&&!outputs.length)return data
    const designs=raw?load(true,raw).items.filter(d=>d.file?.projectId===project.id):[]
    if(!designs.length&&!outputs.length)return data
    const entries=new Map(data?.entries.map(e=>[e.path,e]))
    for(const entry of outputs){
      for(let parent=parentOf(entry.path);parent;parent=parentOf(parent))
        if(!entries.has(parent))entries.set(parent,{path:parent,folder:true,size:0,modified:0})
      entries.set(entry.path,entry)
    }
    for(const d of designs){
      const path=d.file!.path
      for(let parent=parentOf(path);parent;parent=parentOf(parent))
        if(!entries.has(parent))entries.set(parent,{path:parent,folder:true,size:0,modified:0})
      const file=new File([d.kind==='doc'?d.notes:encodeDesign(d)],basename(path))
      entries.set(path,{path,folder:false,size:file.size,modified:d.updated,file})
    }
    return {root:project.path,entries:[...entries.values()]}
  },[raw,data,outputs,project.id,project.path])
  const linkedFiles=useMemo(()=>{
    if(!experiment)return []
    const files=new Set(experiment.files)
    const prefix='experiments/'+experiment.code+'/designs/'
    const documents=documentPaths(experiment)
    if(experiment.code)for(const entry of directory?.entries??[]){
      if(!entry.folder&&(entry.path.startsWith(prefix)||documents.includes(entry.path)))files.add(entry.path)
    }
    return [...files]
  },[directory,experiment])
  return {linkedFiles,data:directory,failed:directory?'':failed,reload:()=>refresh(v=>v+1),example:project.path.startsWith('examples/')}
}
