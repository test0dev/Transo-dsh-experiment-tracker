import {CreateProjectDialog} from './CreateProjectDialog.tsx'
import {loadProjects,saveProject} from '../data/projectStore.ts'
import {Care} from './Care.tsx'
import {LabWorkspace,type RenderLab} from './LabWorkspace.tsx'
import {preferences} from './preferences.ts'
import {Today} from './Today.tsx'
import {Timers,TimerAlerts} from './Timers.tsx'
import {PersonalCalendar} from './PersonalCalendar.tsx'
import {localDate,projectPeriod,type CalendarState} from './calendarModel.ts'
import {localOwner,memberLabel} from './members.ts'
import type {FileActions} from './fileActions.ts'
import {useLayoutEffect,useState} from 'react'
import {Button,Input} from '@deepseek-ai/dsh-client-ui-primitives'
import {active,demo,latest,match,stamp,date,today,calendarDay,currentResult,isClosed,type Experiment} from './demo.ts'
import {ExperimentStatus} from './ExperimentStatus.tsx'
import {Outcomes,StageEditor,StageTag,resultLabel,stageLabel,stageKeys} from './ProjectLifecycle.tsx'
import {ProjectFiles} from './ProjectFiles.tsx'
import {Detail} from './Detail.tsx'
import {Tabs} from './Tabs.tsx'
import {ModulePage} from './ModulePage.tsx'
import {ModuleNav,type ModuleId} from './ModuleNav.tsx'
import {Designs} from './design/Designs.tsx'
import {Gantt} from './Gantt.tsx'
import css from './page.module.css'

function ProjectSummary({rows,zh}:{rows:Experiment[],zh:boolean}){
  const ongoing=rows.filter(active)
  const next=ongoing.filter(e=>e.end).sort((a,b)=>a.end.localeCompare(b.end))[0]
  const late=next&&next.end<date(today())
  const count=zh?`共 ${rows.length} 项实验，${ongoing.length} 项进行中。`:`${ongoing.length} of ${rows.length} experiments active. `
  const suggestion=next?(zh
    ? `${next.id} ${late?'已超过计划结束日，建议核对进度。':'计划于 '+next.end.slice(5).replace('-','/')+' 结束。'}${next.summary}`
    : `${next.id} ${late?'is past its target date. Review progress.':'is due '+next.end+'.'} ${next.summary}`)
    : ongoing.length?(zh?'进行中的实验暂未排期。':'No target dates set.'):''
  return <div className={css.brief}>
    <strong>{zh?'Agent 小结 · 示例':'Agent summary · Demo'}</strong>
    <span>{rows.length?count+suggestion:(zh?'暂无实验记录，关联数据后可查看项目进展。':'No experiment records yet.')}</span>
  </div>
}

let returnTo:{project:string,file:string,experiment?:string}|undefined
export function Tracker({zh,actions,renderLab}:{zh:boolean,actions:FileActions,renderLab:RenderLab}){
  const [restore]=useState(returnTo)
  useLayoutEffect(()=>{returnTo=undefined},[])
  const t=(cn:string,en:string)=>zh?cn:en
  const labels=zh?['方案设计','湿实验','报告整理','已完成','已终止']:['Design','In progress','Reporting','Completed','Stopped']
  const [data,setData]=useState(()=>{
    try{return {...demo,projects:loadProjects(localStorage,demo.projects)}}
    catch{return demo}
  })
  const [storageError,failStorage]=useState(false)
  const [pid,setPid]=useState(restore?.project??'')
  const [eid,setEid]=useState(restore?.experiment??'')
  const [module,setModule]=useState<ModuleId>(()=>restore?'projects':preferences().home)
  const [calendar,setCalendar]=useState<CalendarState>(()=>({day:localDate(new Date()),view:preferences().view,projectId:'',layers:['project','experiment','personal']}))
  const [fromCalendar,setFromCalendar]=useState(false)
  const [visitedDesigns,setVisitedDesigns]=useState(module==='designs')
  const [global,setGlobal]=useState(0)
  const [terms,setTerms]=useState(['',''])
  const [stageFilter,setStageFilter]=useState('')
  const [editingProject,setEditingProject]=useState(false)
  const [initialFile,setInitialFile]=useState<string|undefined>(restore?.experiment?undefined:restore?.file)
  const [projectTab,setProjectTab]=useState(restore&&!restore.experiment?1:0)
  const [query,setQuery]=useState('')
  const [filter,setFilter]=useState('')
  const [target,setTarget]=useState(restore?.experiment?{section:2,search:restore.file}:{section:1,search:''})
  const [creating,create]=useState(false)
  const [fromSearch,setSource]=useState(false)
  const {projects,experiments,recent}=data
  const project=projects.find(p=>p.id===pid)
  const period=project&&projectPeriod(project,experiments)
  const result=project?currentResult(project):undefined
  const phaseStart=project?.history.findLast((r,i)=>project.history[i-1]?.stage!==r.stage)
  const current=experiments.find(e=>e.id===eid)
  const forProject=(id:string)=>experiments.filter(e=>e.project===id).sort(latest)
  const rows=forProject(pid)
  const filtered=rows.filter(e=>(!filter||String(e.status)===filter)&&match(e,query))
  const term=terms[global]||''
  function update(changes:Partial<typeof demo>){
    if(changes.projects){
      try{
        for(const p of changes.projects)if(!projects.includes(p))saveProject(localStorage,p)
        failStorage(false)
      }catch{failStorage(true)}
    }
    if(changes.experiments)demo.experiments=changes.experiments
    if(changes.recent)demo.recent=changes.recent
    setData(previous=>({...previous,...changes}))
  }
  function visit(id:string){
    update({recent:[id,...demo.recent.filter(x=>x!==id)].slice(0,3)})
  }
  function navigate(id='',e?:Experiment,section=1,search=''){
    if(!id)setFromCalendar(false)
    if(id&&pid!==id){
      const next=projects.find(p=>p.id===id)
      setProjectTab(next&&isClosed(currentResult(next).stage)?2:0)
      setInitialFile(undefined);setFilter('');setQuery('')
    }
    setSource(!!e&&!pid&&!!global)
    create(false);setPid(id);setEid(e?.id||'');setTarget({section,search})
    if(id)visit(e?.id||id)
  }
  function open(e:Experiment,search=''){
    navigate(e.project,e,search?match(e,search)?.[1]:1,search.trim())
  }
  function change(patch:Partial<Experiment>,text:string){
    if(!current)return
    const time=Date.now()
    const completedOn=patch.status===undefined||patch.status===current.status
      ?current.completedOn:patch.status===3?localDate(new Date(time)):undefined
    const next={...current,...patch,completedOn,updated:time,events:[...current.events,{ownerId:localOwner.id,time,text}]}
    update({experiments:experiments.map(e=>e===current?next:e)})
  }
  const title=t('实验项目','Projects')
  const demoNotice=(!project||project.path.startsWith('examples/'))&&<small>{t('公开图像 · 模拟记录 · 模拟进度刷新后重置','Public images · simulated records · resets on reload')}</small>
  const results=(list:Experiment[],search:string)=>list.map(e=>
    <button key={e.id} className={css.result} onClick={()=>open(e,search)}>
      <span><strong>{e.name}</strong>　<ExperimentStatus status={e.status} labels={labels}/>
      <small>{projects.find(p=>p.id===e.project)?.name} / {e.id} · {stamp(e.updated)}</small>
      {search?match(e,search)?.[0]:e.summary}</span><span>{e.progress}%　›</span>
    </button>)
  const listing=projects.filter(p=>{
    const r=currentResult(p)
    return (!stageFilter||stageFilter===r.stage)&&[p.name,p.path,p.intro,r.conclusion,...r.files].some(x=>x.toLowerCase().includes(term.trim().toLowerCase()))
  }).map(p=>{
    const all=forProject(p.id)
    return {...p,result:currentResult(p),recent:all.find(active)?.summary,total:all.length,ongoing:all.filter(active).length,updated:Math.max(p.updated,all[0]?.updated??0)}
  }).sort(latest)
  const found=experiments.filter(e=>match(e,term)).sort(latest)
  const empty=<p className={css.empty}>{t('暂无匹配记录','No matching records')}</p>
  function selectModule(next:ModuleId){
    if(next==='designs')setVisitedDesigns(true)
    setModule(next)
  }
  const lab = module==='resources'||module==='settings'
  const moduleProps = {zh,experiments,projects}
  function renderModule(){
    switch(module){
      case 'care': return <Care zh={zh} projects={projects}/>
      case 'today': return <Today {...moduleProps} showDay={day=>{
        setCalendar({day,view:'timeGridDay',projectId:'',layers:['project','experiment','personal']})
        selectModule('calendar')
      }}/>
      case 'calendar': return <PersonalCalendar {...moduleProps} state={calendar} change={setCalendar} open={(id,e)=>{
        selectModule('projects');navigate(id,e);setFromCalendar(true);setSource(false)
      }}/>
      case 'tools': return <Timers {...moduleProps}/>
      case 'resources':
      case 'settings': return <LabWorkspace projects={projects} zh={zh} settings={module==='settings'} renderLab={renderLab} onView={view=>setCalendar(c=>({...c,view}))}/>
    }
  }
  return <div className={css.shell}>
    <ModuleNav zh={zh} active={module} select={selectModule}/>
    <TimerAlerts zh={zh}/>
    {storageError&&<small role="alert">{t('项目未能保存到本机，刷新后更改将丢失。','Project changes could not be saved locally.')}</small>}
    {visitedDesigns&&<Designs zh={zh} hidden={module!=='designs'}/>}
    {module!=='projects'&&module!=='designs'&&<ModulePage key={module} className={lab?css.fill:undefined}>{renderModule()}</ModulePage>}
    <ModulePage hidden={module!=='projects'} positionKey={eid||pid||'library'}>
      {project&&<div className={css.trail}>
        <nav aria-label={t('项目路径','Project path')}>
          {fromCalendar&&<Button size="sm" onClick={()=>{navigate();selectModule('calendar')}}>{t('‹ 返回日历','‹ Calendar')}</Button>}
          <Button size="sm" onClick={()=>navigate()}>{title}</Button> /
          {current?<><Button size="sm" onClick={()=>navigate(pid)}>{project.name}</Button> / {eid}</>:project.name}
        </nav>
        {demoNotice}
      </div>}
      {!current&&<>
        <header className={css.header}><div>
          <div className={css.titleLine}><h1>{project?.name||t('我的项目','My projects')}</h1>{result&&<StageTag stage={result.stage} zh={zh}/>}</div>
          {!project&&demoNotice}
          {project&&<small>{project.path}　·　{t('立项','Opened')} {date(calendarDay(project.history[0]!.time))}　·　{t('负责人','Owner')} {project.responsible||memberLabel(project.ownerId,zh)}{period&&<>　·　{result?.stage==='completed'?t('项目周期','Project period'):t('计划周期','Schedule')} {period.start} – {period.end}</>}</small>}
          </div>
           {project&&<div className={css.actions}>{result&&!isClosed(result.stage)&&<Button onClick={()=>{
            const today=localDate(new Date())
            const day=period?(period.start<=today&&today<=period.end?today:period.start):localDate(new Date(project.history[0]!.time))
            setCalendar({...calendar,day,projectId:project.id,layers:['project','experiment','personal']})
            navigate();selectModule('calendar')
          }}>{t('查看日历','View calendar')}</Button>}<Button variant="outline" onClick={()=>setEditingProject(true)}>{t('更新项目','Update project')}</Button></div>}
          {!project&&<div className={css.actions}>
            <Button variant="primary" onClick={()=>create(true)}>{t('＋ 新建项目','＋ Project')}</Button></div>}
        </header>
        {creating&&<CreateProjectDialog zh={zh} projects={projects} close={()=>create(false)} save={next=>{
          update({projects:[...projects,next]})
          navigate(next.id)
        }}/>}
      </>}
      {!project?<><div className={css.actions}><small>{t('最近访问','Recent')}</small>{recent.map(id=>{
        const e=experiments.find(x=>x.id===id)
        const p=projects.find(x=>x.id===id)
        return <Button key={id} size="sm" variant="outline" onClick={()=>e?open(e):navigate(id)}>{p?.name||e?.name}</Button>
      })}</div>
      <div className={css.search}>
        {!global&&<select aria-label={t('项目状态','Project status')} value={stageFilter} onChange={e=>setStageFilter(e.target.value)}>
          <option value="">{t('全部状态','All statuses')}</option>
          {stageKeys.map(s=><option key={s} value={s}>{stageLabel(s,zh)}</option>)}
        </select>}
        <Input type="search" value={term} placeholder={global?t('搜索实验、日志、报告或文件名','Search experiments and files'):t('搜项目、结论、成果','Project or result')} onChange={e=>setTerms(terms.map((x,i)=>i===global?e.target.value:x))}/></div>
      <Tabs id="et-library" labels={[t('全部项目','All projects'),t('全局检索','Global search')]} value={global} onChange={setGlobal}>
        {global?(found.length?results(found,term):empty):<>
          <div className={css.columns}>
            <span>{t('项目名称','Project')}</span><span>{t('项目状态','Status')}</span>
            <span>{t('进展与结论','Progress and findings')}</span><span>{t('进行中 / 实验总数','Active / total')}</span>
            <span>{t('最近更新 ↓','Updated ↓')}</span>
          </div>
          {listing.map(p=><button key={p.id} className={css.project} onClick={()=>navigate(p.id)}>
            <span className={css.name}><strong>{p.name}</strong><small>{p.path}</small></span>
            <span><StageTag stage={p.result.stage} zh={zh}/></span>
            <span className={css.finding}>
              <span>{p.result.conclusion||p.recent||p.intro||t('暂无进展','No updates')}</span>
              {p.result.conclusion&&<small>{resultLabel(p.result,zh)} · {p.result.files.length} {t('份成果文件','files')}</small>}
            </span>
            <span><span className={css.mobileLabel}>{t('进行中 / 实验总数　','Active / total　')}</span>{p.ongoing} / {p.total}</span><small>{stamp(p.updated)}</small>
          </button>)}{!listing.length&&empty}</>}
      </Tabs></>:!current?<>
        {projectTab===1?null:result&&isClosed(result.stage)?<div className={css.closedBrief}>
          <strong>{stageLabel(result.stage,zh)} · {date(calendarDay(phaseStart?.time??result.time))}</strong>
          <span>{projectTab===2? t('已收录 '+result.files.length+' 份成果文件，关联 '+result.evidence.length+' 项实验。',result.files.length+' files · '+result.evidence.length+' supporting experiments'):result.conclusion}</span>
        </div>:<ProjectSummary rows={rows} zh={zh}/>}
        {editingProject&&<StageEditor project={project} rows={rows} zh={zh} close={()=>setEditingProject(false)} save={(next,responsible)=>{
          update({projects:projects.map(p=>p.id===pid?{...p,responsible,updated:next.time,history:[...p.history,next]}:p)})
          if(isClosed(next.stage)&&calendar.projectId===pid)setCalendar({...calendar,projectId:''})
          setEditingProject(false)
          setProjectTab(isClosed(next.stage)||next.stage==='review'||next.conclusion?2:0)
        }}/>}
        <Tabs id="et-project" labels={[t('实验列表','Experiments'),t('项目资料','Resources'),t('项目成果','Results')]} value={projectTab} onChange={setProjectTab}>
          {projectTab===0?<><div className={css.projectTools}>
          <Input type="search" value={query} aria-label={t('检索实验','Search experiments')}
            placeholder={t('搜索编号、实验、日志或文件','Search by ID, name, log or file')} onChange={e=>setQuery(e.target.value)}/>
          <select aria-label={t('状态','Status')} value={filter} onChange={e=>setFilter(e.target.value)}>
            <option value="">{t('全部状态','All statuses')}</option>
            {labels.map((x,i)=><option key={i} value={i}>{x}</option>)}
          </select>
        </div>
        {!rows.length?<p className={css.empty}>{t('当前项目暂无实验。','No experiments in this project.')}</p>
          :!filtered.length?empty:<Gantt rows={filtered} all={rows} query={query} open={e=>open(e,query)} labels={labels} zh={zh}/>}
        </>:projectTab===1?<ProjectFiles actions={actions} beforeEdit={file=>{returnTo=file?{project:pid,file}:undefined}} key={pid} project={project} initial={initialFile} onSelect={setInitialFile} zh={zh} rows={rows}/>
          :<Outcomes project={project} rows={rows} zh={zh} edit={()=>setEditingProject(true)}
            openFile={name=>{setInitialFile(name);setProjectTab(1)}}
            openEvidence={e=>navigate(pid,e,e.report?3:1)}/>}
        </Tabs>
      </>:<>
          {fromSearch&&<Button onClick={()=>navigate()} size="sm">{t('← 返回检索结果','← Search results')}</Button>}
          <Detail timers={<Timers {...moduleProps} initial={eid}/>} key={eid} {...{current,change,labels,t,target,actions,zh,project}}
            beforeEdit={file=>{returnTo=file?{project:pid,experiment:eid,file}:undefined}}/>
        </>}
    </ModulePage>
  </div>
}
