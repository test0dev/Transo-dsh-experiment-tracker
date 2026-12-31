import type { Stage, ProjectResult, Project, Experiment } from '../data/projects.ts'
export type { Stage, ProjectResult, Project, Allocation, Material, Experiment, Picture, Entry } from '../data/projects.ts'
import {localOwner} from './members.ts'
export function lifecycle(stage:Stage,time:number,conclusion='',evidence:string[]=[],files:string[]=[]):ProjectResult {
  return {ownerId:localOwner.id,stage,time,conclusion,evidence,files}
}
export { active, isClosed } from './recordStatus.ts'
export const currentResult=(project:Project)=>project.history[project.history.length-1]!

// Use local calendar dates for both timestamped logs and date-only plan boundaries.
export function calendarDay(time:number){
  const d = new Date(time)
  return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())
}
export const DAY = 86400000
export const date = (time:number) => new Date(time).toISOString().slice(0,10)
export const stamp = (time:number) => new Date(time).toLocaleString([], {month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
export const today = () => {
  const d = new Date()
  return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())
}
export const latest = (a:{updated:number}, b:{updated:number}) => b.updated - a.updated
export function match(e:Experiment,query:string){
  const entries:[string,number][]=[[e.name,1],[e.code??e.id,1],[e.summary,1],[e.plan,0],[e.report,3]]
  entries.push([e.goal,0],[e.deliverable,0])
  for(const m of e.materials)entries.push([[m.name,m.code,m.locationText].filter(Boolean).join(' · '),0])
  for(const f of e.files) entries.push([f,2])
  for(const log of e.logs) entries.push([log.text,1])
  return entries.find(([text])=>text.toLowerCase().includes(query.trim().toLowerCase()))
}
