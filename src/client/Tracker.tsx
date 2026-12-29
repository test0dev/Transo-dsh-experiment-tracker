import { QuoteResource } from './QuoteResource.tsx'
import { logSummary } from './logSummary.ts'
import { recordSummary } from './RecordMarkdown.tsx'
import {sync as syncTimers} from './timerService.ts'
import {forgetFiles} from './directory.ts'
import {CreateExperiment} from './CreateExperiment.tsx'
import type {LabLink} from '../data/resourceLink.ts'
import {refreshAfterTool,searchLocal,type SearchHit} from '../data/database.ts'
import {RelatedResults,TodaySearch,targets} from './RelatedResults.tsx'
import {CreateProjectDialog} from './CreateProjectDialog.tsx'
import {readTracker,commitProject,commitExperiment} from './trackerData.ts'
import {buildSearch,experimentText,projectText,normalizeExperimentCode} from '../data/search.ts'
import {Care} from './Care.tsx'
import {LabWorkspace} from './LabWorkspace.tsx'
import {preferences} from './preferences.ts'
import {Today} from './Today.tsx'
import {Timers,TimerAlerts} from './Timers.tsx'
import {PersonalCalendar} from './PersonalCalendar.tsx'
import {localTime} from '../data/planning.ts'
import {readAppointments,localDate,projectPeriod,type CalendarState} from './calendarModel.ts'
import {localOwner,memberLabel} from './members.ts'
import type {FileActions} from './fileActions.ts'
import {useLayoutEffect,useState,useEffect,useMemo} from 'react'
import {Button,Input} from '@deepseek-ai/dsh-client-ui-primitives'
import {active,latest,match,stamp,date,today,calendarDay,currentResult,isClosed,type Experiment} from './demo.ts'
import {ExperimentStatus,experimentLabels} from './ExperimentStatus.tsx'
import {Outcomes,StageEditor,StageTag,resultLabel,stageLabel,stageKeys} from './ProjectLifecycle.tsx'
import {ProjectFiles} from './ProjectFiles.tsx'
import {Detail} from './Detail.tsx'
import {Tabs} from './Tabs.tsx'
import {ModulePage} from './ModulePage.tsx'
import {ModuleNav,type ModuleId} from './ModuleNav.tsx'
import {Templates} from './templates/Templates.tsx'
import type {DesignTarget} from './design/DesignPreview.tsx'
import {Designs} from './design/Designs.tsx'
import {Gantt} from './Gantt.tsx'
import css from './page.module.css'

function ProjectSummary({rows,zh}:{rows:Experiment[],zh:boolean}){
  const ongoing=rows.filter(active)
  const next=ongoing.filter(e=>e.end).sort((a,b)=>a.end.localeCompare(b.end))[0]
  const late=next&&(next.end.includes('T')?next.end<=localTime(new Date()):next.end<date(today()))
  const count=zh?`共 ${rows.length} 项实验，${ongoing.length} 项进行中。`:`${ongoing.length} of ${rows.length} experiments active. `
  const suggestion=next?(zh
    ? `${next.code??next.id} ${late?'已超过计划结束日，建议核对进度。':'计划于 '+next.end.slice(5).replace('-','/').replace('T',' ')+' 结束。'}${recordSummary(next.summary)}`
    : `${next.code??next.id} ${late?'is past its target date. Review progress.':'is due '+next.end.replace('T',' ')+'.'} ${recordSummary(next.summary)}`)
    : ongoing.length?(zh?'进行中的实验暂未排期。':'No target dates set.'):''
  return <div className={css.brief}>
    <strong>{zh?'项目小结':'Project summary'}</strong>
    <span>{rows.length?count+suggestion:(zh?'暂无实验记录，关联数据后可查看项目进展。':'No experiment records yet.')}</span>
  </div>
}

let returnTo:{project:string,file:string,experiment?:string}|undefined
export function Tracker({zh,actions,target:request,consumed,visible}:{visible?:boolean,zh:boolean,actions:FileActions,target?:DesignTarget|LabLink,consumed:()=>void}){
  // Docked tabs retain their own file selection while the Markdown editor is open.
  const standalone=visible===undefined
  const [restore]=useState(standalone?returnTo:undefined)
  useLayoutEffect(()=>{returnTo=undefined},[])
  const t=(cn:string,en:string)=>zh?cn:en
  const labels=experimentLabels(zh)
  const [module,setModule]=useState<ModuleId>(()=>restore?'projects':preferences().home)
  const [toolRevision,refresh]=useState(0)
  const [data,setData]=useState(()=>readTracker())
  useEffect(()=>{
    if(visible===false)return
    let active=true
    async function check(first=false){
      try{
        if((await refreshAfterTool() || first) && active){
          setData(previous=>readTracker(previous))
          refresh(v=>v+1)
        }
      }catch{/* Retry on the next check. */}
    }
    void check(true)
    const checkVisible=()=>{if(!document.hidden)void check()}
    const timer=window.setInterval(checkVisible,3000)
    document.addEventListener('visibilitychange',checkVisible)
    window.addEventListener('focus',checkVisible)
    return ()=>{active=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',checkVisible);window.removeEventListener('focus',checkVisible)}
  },[visible])
  const [deletionNotice,notice]=useState('')
  const [workspaceError,warnWorkspace]=useState(false)
  const [storageError,failStorage]=useState(false)
  const [pid,setPid]=useState(restore?.project??'')
  const [eid,setEid]=useState(restore?.experiment??'')
  const [destination,jump]=useState<SearchHit>()
  const [calendar,setCalendar]=useState<CalendarState>(()=>({day:localDate(new Date()),view:preferences().view,projectId:'',layers:['project','experiment','personal']}))
  const [fromCalendar,setFromCalendar]=useState(false)
  const [visitedTemplates,setVisitedTemplates]=useState(module==='templates')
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
  const workspaceId=module==='projects'&&!pid?actions.currentWorkspaceId():undefined
  const linked=workspaceId&&projects.find(p=>p.workspaceId===workspaceId)
  const project=projects.find(p=>p.id===pid)
  const period=project&&projectPeriod(project,experiments)
  const result=project?currentResult(project):undefined
  const phaseStart=project?.history.findLast((r,i)=>project.history[i-1]?.stage!==r.stage)
  const current=experiments.find(e=>e.id===eid)
  const grouped=useMemo(()=>{
    const byProject=new Map<string,Experiment[]>()
    for(const e of [...experiments].sort(latest)){
      if(!byProject.has(e.project))byProject.set(e.project,[])
      byProject.get(e.project)!.push(e)
    }
    return byProject
  },[experiments])
  const forProject=(id:string)=>grouped.get(id)??[]
  const rows=forProject(pid)
  const searchExperiments=useMemo(()=>buildSearch(experiments.map(e=>({id:e.id,title:e.name,code:e.code??e.id,text:experimentText(e),e}))),[experiments])
  const searchProjects=useMemo(()=>buildSearch(projects.map(p=>({id:p.id,title:p.name,code:p.code,text:p.path+' '+projectText(p),p}))),[projects])
  const filtered=(query.trim()?searchExperiments(query).map(r=>r.e).filter(e=>e.project===pid):rows).filter(e=>!filter||String(e.status)===filter)
  const term=terms[global]||''
  function showSavedProject(p:typeof projects[number]){
    failStorage(false)
    setData(prev=>({...prev,projects:[...prev.projects.filter(x=>x.id!==p.id),p]}))
  }
  async function storeProject(p:typeof projects[number]){
    try{await commitProject(p)}catch{failStorage(true);return false}
    showSavedProject(p)
    return true
  }
  function visit(id:string){
    setData(prev=>({...prev,recent:[id,...prev.recent.filter(x=>x!==id)].slice(0,3)}))
  }
  function navigate(id='',e?:Experiment,section=1,search=''){
    notice('')
    warnWorkspace(false)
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
  async function change(patch:Partial<Experiment>,text:string){
    if(!current)return false
    const time=Date.now()
    const completedOn=patch.status===undefined||patch.status===current.status
      ?current.completedOn:patch.status===3?localDate(new Date(time)):undefined
    const next={...current,...patch,completedOn,updated:time,events:[...current.events,{ownerId:localOwner.id,time,text}]}
    if(!project?.path.startsWith('examples/')){
      try{await commitExperiment(next)}catch(error){
        if(error instanceof Error&&error.message==='document-conflict'){
          notice(t('方案或 SOP 文件已在外部修改，请先备份并移开冲突文件。','Plan or SOP edited externally. Back up and move the conflicting file first.'))
          return false
        }
        failStorage(true);return false
      }
      failStorage(false)
    }
    setData(prev=>({...prev,experiments:prev.experiments.map(e=>e.id===next.id?next:e)}))
    return true
  }
  const title=t('实验项目','Projects')
  const demoNotice=(project?[project]:projects).some(p=>p.path.startsWith('examples/'))&&<small>{t('公开图像 · 模拟记录 · 模拟进度刷新后重置','Public images · simulated records · resets on reload')}</small>
  const results=(list:Experiment[],search:string)=>list.map(e=>
    <button key={e.id} className={css.result} onClick={()=>open(e,search)}>
      <span><strong>{e.name}</strong>　<ExperimentStatus status={e.status} labels={labels}/>
      <small>{projects.find(p=>p.id===e.project)?.name} / {e.code??e.id} · {stamp(e.updated)}</small>
      {search?recordSummary(logSummary(match(e,search)?.[0]??e.summary)):recordSummary(e.summary)}</span><span>{e.progress}%　›</span>
    </button>)
  const listing=global?[]:searchProjects(term).map(r=>r.p).filter(p=>!stageFilter||stageFilter===currentResult(p).stage).map(p=>{
    const all=forProject(p.id)
    return {...p,result:currentResult(p),recent:all.find(active)?.summary,total:all.length,ongoing:all.filter(active).length,updated:Math.max(p.updated,all[0]?.updated??0)}
  })
  if(!term.trim())listing.sort(latest)
  const found=!global?[]:term.trim()?searchExperiments(term).map(r=>r.e):[...experiments].sort(latest)
  const empty=<p className={css.empty}>{!global&&!projects.length?t('暂无项目','No projects yet'):t('暂无匹配记录','No matching records')}</p>
  function selectModule(next:ModuleId){
    if(next==='templates')setVisitedTemplates(true)
    if(next==='designs')setVisitedDesigns(true)
    jump(undefined)
    setModule(next)
  }
  const [designTarget,setDesignTarget]=useState<DesignTarget>()
  const [linkError,setLinkError]=useState(false)
  useLayoutEffect(()=>{
    if(!request)return
    setLinkError(false)
    if('path' in request){
      selectModule('designs')
      setDesignTarget(request)
      consumed()
      return
    }
    let cancelled=false
    async function follow(link:LabLink){
      try{
        const matches=await searchLocal('',link)
        const code=normalizeExperimentCode(link.id.toUpperCase())
        const hit=matches.find(row=>row.entity===link.entity && (row.id===link.id || row.code===code))
        if(!hit)throw Error('missing')
        await refreshAfterTool()
        if(cancelled)return
        const latest=readTracker(data)
        setData(latest)
        refresh(v=>v+1)
        openResult(targets[hit.entity]![0],hit,latest.experiments)
      }catch{
        if(!cancelled)setLinkError(true)
      }finally{
        if(!cancelled)consumed()
      }
    }
    void follow(request)
    return ()=>{cancelled=true}
  },[request])
  function openResult(target:ModuleId,hit:SearchHit,rows=experiments){
    selectModule(target)
    jump(hit)
    if(hit.entity==='project')navigate(hit.id)
    if(hit.entity==='experiment'){
      const e=rows.find(item=>item.id===hit.id)
      if(e){open(e);setSource(false)}
    }
    if(hit.entity==='appointment'){
      const event=readAppointments()?.find(a=>a.id===hit.id)
      if(event)setCalendar({day:event.start.slice(0,10),view:'timeGridDay',projectId:'',layers:['project','experiment','personal']})
    }
  }
  const lab = module==='resources'||module==='settings'
  const moduleProps = {zh,experiments,projects}
  function renderModule(){
    switch(module){
      case 'care': return <Care destination={destination} zh={zh} projects={projects}/>
      case 'today': return <Today {...moduleProps} search={<TodaySearch zh={zh} open={openResult}
        local={q=>[
          ...searchProjects(q).map(({p})=>({entity:'project',id:p.id,title:p.name,code:p.code??p.id})),
          ...searchExperiments(q).map(({e})=>({entity:'experiment',id:e.id,title:e.name,code:e.code??e.id}))
        ]}/>} destination={destination} toolRevision={toolRevision} showDay={day=>{
        setCalendar({day,view:'timeGridDay',projectId:'',layers:['project','experiment','personal']})
        selectModule('calendar')
      }}/>
      case 'calendar': return <PersonalCalendar {...moduleProps} state={calendar} change={setCalendar} open={(id,e)=>{
        selectModule('projects');navigate(id,e);setFromCalendar(true);setSource(false)
      }}/>
      case 'tools': return <Timers {...moduleProps} selected={destination?.id}/>
      case 'resources':
      case 'settings': return <LabWorkspace onExamples={()=>{setData(previous=>readTracker(previous));refresh(v=>v+1)}} destination={destination} projects={projects} zh={zh} settings={module==='settings'} onView={view=>setCalendar(c=>({...c,view}))}/>
    }
  }
  return <div className={css.shell}>
    <ModuleNav zh={zh} active={module} select={selectModule}/>
    {visible!==false&&<TimerAlerts zh={zh}/>}
    {linkError&&<small role="alert">{t('无法打开该资源，请检查记录是否仍存在。','Cannot open this resource. Check that it still exists.')} <button onClick={()=>setLinkError(false)}>×</button></small>}
    {storageError&&<small role="alert">{t('保存失败，请重试。','Could not save. Please retry.')}</small>}
    {visitedDesigns&&<Designs target={designTarget} revision={toolRevision} projects={projects} experiments={experiments} files={actions} selected={destination?.entity==='design'?destination.id:undefined} zh={zh} hidden={module!=='designs'}/>}
    {visitedTemplates&&<Templates destination={destination} zh={zh} hidden={module!=='templates'}/>}
    {module!=='projects'&&module!=='designs'&&module!=='templates'&&<ModulePage key={module} className={lab?css.fill:undefined}>{renderModule()}</ModulePage>}
    <ModulePage hidden={module!=='projects'} positionKey={eid||pid||'library'}>
      {project&&<div className={css.trail}>
        <nav aria-label={t('项目路径','Project path')}>
          {fromCalendar&&<Button size="sm" onClick={()=>{navigate();selectModule('calendar')}}>{t('‹ 返回日历','‹ Calendar')}</Button>}
          <Button size="sm" onClick={()=>navigate()}>{title}</Button> /
          {current?<><Button size="sm" onClick={()=>navigate(pid)}>{project.name}</Button> / {current.code??eid}</>:project.name}
        </nav>
        {demoNotice}
      </div>}
      {deletionNotice&&<div role="status" className={css.deletionNotice}>{deletionNotice} <Button size="sm" onClick={()=>notice('')}>{t('关闭','Dismiss')}</Button></div>}
      {!current&&<>
        <header className={project?css.projectHeader:css.header}>
          <div>
            <div className={css.titleLine}><h1>{project?.name||t('我的项目','My projects')}</h1>{result&&<StageTag stage={result.stage} zh={zh}/>}</div>
            {!project&&demoNotice}
          </div>
          {project&&<div className={css.projectActions}>
            {!project.path.startsWith('examples/')&&<QuoteResource zh={zh} kind={t('项目','Project')} entity="project" id={project.id} name={project.name} code={project.code}/>}
            {project.workspaceId&&<Button size="sm" variant="outline" onClick={async()=>{
              warnWorkspace(false)
              try{await actions.openWorkspace(project.workspaceId!)}catch{warnWorkspace(true)}
            }}>{t('打开工作区','Open workspace')}</Button>}
            {result&&!isClosed(result.stage)&&<Button size="sm" variant="outline" onClick={()=>{
              const today=localDate(new Date())
              const day=period?(period.start<=today&&today<=period.end?today:period.start):localDate(new Date(project.history[0]!.time))
              setCalendar({...calendar,day,projectId:project.id,layers:['project','experiment','personal']})
              navigate();selectModule('calendar')
            }}>{t('查看日历','View calendar')}</Button>}
            <Button size="sm" variant="outline" onClick={()=>setEditingProject(true)}>{t('更新项目','Update project')}</Button>
          </div>}
          {project&&<small>{project.code&&project.code+' · '}{project.path}　·　{t('立项','Opened')} {date(calendarDay(project.history[0]!.time))}　·　{t('负责人','Owner')} {project.responsible||memberLabel(project.ownerId,zh)}{!!project.memberNames?.length&&<>　·　{t('成员','Members')} {project.memberNames.join(zh?'、':', ')}</>}{period&&<>　·　{result?.stage==='completed'?t('项目周期','Project period'):t('计划周期','Schedule')} {period.start} – {period.end}</>}</small>}
          {!project&&<div className={css.actions}>
            {linked&&<Button variant="outline" onClick={()=>navigate(linked.id)}>{t('当前工作区项目','Workspace project')} · {linked.name}</Button>}
            <Button variant="primary" onClick={()=>create(true)}>{t('＋ 新建项目','＋ Project')}</Button></div>}
        </header>
        {workspaceError&&<small role="alert">{t('无法打开关联的 DSH 工作区，请检查工作区是否仍存在。','Cannot open the linked DSH workspace. Check that it still exists.')}</small>}
        {creating&&<CreateProjectDialog pickDirectory={actions.pickDirectory} zh={zh} projects={projects} close={()=>create(false)} save={next=>{
          showSavedProject(next)
          navigate(next.id)
        }}/>}
      </>}
      {!project?<>{recent.length>0&&<div className={css.actions}><small>{t('最近访问','Recent')}</small>{recent.map(id=>{
        const e=experiments.find(x=>x.id===id)
        const p=projects.find(x=>x.id===id)
        return <Button key={id} size="sm" variant="outline" onClick={()=>e?open(e):navigate(id)}>{p?.name||e?.name}</Button>
      })}</div>}
      <div className={css.search}>
        {!global&&<select aria-label={t('项目状态','Project status')} value={stageFilter} onChange={e=>setStageFilter(e.target.value)}>
          <option value="">{t('全部状态','All statuses')}</option>
          {stageKeys.map(s=><option key={s} value={s}>{stageLabel(s,zh)}</option>)}
        </select>}
        <Input type="search" value={term} placeholder={global?t('搜索项目、实验、模板或其他记录','Search all records'):t('搜项目、结论、成果','Project or result')} onChange={e=>setTerms(terms.map((x,i)=>i===global?e.target.value:x))}/></div>
      <Tabs id="et-library" labels={[t('全部项目','All projects'),t('全局检索','Global search')]} value={global} onChange={setGlobal}>
         {global?<>{results(found,term)}
          {module==='projects'&&<RelatedResults key={toolRevision} query={term} zh={zh} empty={!found.length}
            open={openResult}/>}
        </>:<>
          <div className={css.columns}>
            <span>{t('项目名称','Project')}</span><span>{t('项目状态','Status')}</span>
            <span>{t('进展与结论','Progress and findings')}</span><span>{t('进行中 / 实验总数','Active / total')}</span>
            <span>{t('最近更新 ↓','Updated ↓')}</span>
          </div>
          {listing.map(p=><button key={p.id} className={css.project} onClick={()=>navigate(p.id)}>
            <span className={css.name}><strong>{p.name}</strong><small>{p.code&&p.code+' · '}{p.path}</small></span>
            <span><StageTag stage={p.result.stage} zh={zh}/></span>
            <span className={css.finding}>
              <span>{recordSummary(p.result.conclusion||p.recent||p.intro)||t('暂无进展','No updates')}</span>
              {p.result.conclusion&&<small>{resultLabel(p.result,zh)} · {p.result.files.length} {t('份成果文件','files')}</small>}
            </span>
            <span><span className={css.mobileLabel}>{t('进行中 / 实验总数　','Active / total　')}</span>{p.ongoing} / {p.total}</span><small>{stamp(p.updated)}</small>
          </button>)}{!listing.length&&empty}</>}
      </Tabs></>:!current?<>
        {projectTab===1?null:result&&isClosed(result.stage)?<div className={css.closedBrief}>
          <strong>{stageLabel(result.stage,zh)} · {date(calendarDay(phaseStart?.time??result.time))}</strong>
          <span>{projectTab===2? t('已收录 '+result.files.length+' 份成果文件，关联 '+result.evidence.length+' 项实验。',result.files.length+' files · '+result.evidence.length+' supporting experiments'):recordSummary(result.conclusion)}</span>
        </div>:<ProjectSummary rows={rows} zh={zh}/>}
        {editingProject&&<StageEditor project={project} rows={rows} zh={zh} close={()=>setEditingProject(false)} save={async (next,responsible,memberNames)=>{
          if(!await storeProject({...project,responsible,memberNames,updated:next.time,history:[...project.history,next]}))return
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
          {result&&!isClosed(result.stage)&&!project.path.startsWith('examples/')&&
            <CreateExperiment key={project.id} project={project} zh={zh} onCreated={experiment=>{
              setQuery('');setFilter('')
              setData(previous=>readTracker(previous))
              open(experiment)
            }}/>}
        </div>
        {!rows.length?<p className={css.empty}>{t('当前项目暂无实验。','No experiments in this project.')}</p>
          :!filtered.length?empty:<Gantt rows={filtered} all={rows} query={query} open={e=>open(e,query)} labels={labels} zh={zh}/>}
        </>:projectTab===1?<ProjectFiles revision={toolRevision} actions={actions} beforeEdit={file=>{returnTo=standalone&&file?{project:pid,file}:undefined}} key={pid} project={project} initial={initialFile} onSelect={setInitialFile} zh={zh} rows={rows}/>
          :<Outcomes project={project} rows={rows} zh={zh} edit={()=>setEditingProject(true)}
            openFile={name=>{setInitialFile(name);setProjectTab(1)}}
            openEvidence={e=>navigate(pid,e,e.report?3:1)}/>}
        </Tabs>
      </>:<>
          {fromSearch&&<Button onClick={()=>navigate()} size="sm">{t('← 返回检索结果','← Search results')}</Button>}
          <Detail openSop={({id,body})=>openResult('templates',{entity:'protocol',id,title:body.title,code:body.code??''})} onDeleted={result=>{
            forgetFiles(project.path,result.files)
            syncTimers()
            setData(previous=>({...readTracker(previous),recent:previous.recent.filter(id=>id!==eid)}))
            setQuery('');setFilter('');setProjectTab(0);navigate(project.id)
            notice(t('已删除实验 ','Deleted experiment ')+current.code+
              (result.count?t(`，已将 ${result.count} 个文件移入回收目录`,` · Moved ${result.count} files to recovery folders`)+' · '+result.folders.join(' · '):t('，未移动文件。',' · No files moved.'))+
              (result.skipped?t(`。已跳过 ${result.skipped} 个共用、缺失或无法安全确认的文件。`,` · Skipped ${result.skipped} shared, missing or unverified files.`):''))
          }} timers={<Timers {...moduleProps} initial={eid}/>} key={eid} {...{current,change,labels,t,target,actions,zh,project}}
            beforeEdit={file=>{returnTo=standalone&&file?{project:pid,experiment:eid,file}:undefined}}/>
        </>}
    </ModulePage>
  </div>
}
