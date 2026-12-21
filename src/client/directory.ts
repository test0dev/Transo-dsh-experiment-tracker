import {useEffect,useState} from 'react'
import type {Project} from './demo.ts'

export type Entry={path:string,folder:boolean,size:number,modified:number,file?:File}
export type Directory={root:string,entries:Entry[]}
export const parentOf=(path:string)=>path.slice(0,Math.max(0,path.lastIndexOf('/')))
export const basename=(path:string)=>path.slice(path.lastIndexOf('/')+1)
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

export function useDirectory(project:Project){
  const [version,refresh]=useState(0)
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
  return {data,failed,reload:()=>refresh(v=>v+1),example:project.path.startsWith('examples/')}
}
