type Workspace={workspaceId:string,path:string,sessionIds:string[]}
type Services={
  'remote.desktopFiles':{open(request:{path:string}):Promise<{ok:boolean,error?:{message?:string}}>}
  remote:{desktopFiles:Services['remote.desktopFiles']}
  workspaces:{list:{getSnapshot():{items:Workspace[]}},create(input:{path:string}):Promise<Workspace>}
  uiWorkspace:{pickDirectory():Promise<string|null>,openWorkspace(id:string):Promise<void>,connectWorkspace(id:string):Promise<string>,openSession(id:string):void}
  uiSession:{adapter:{current:{getSnapshot():{key?:string}}}}
  sidebarRightTabs:{get(kind:string):unknown}
  sidebarRight:{openResource(address:string,options:{kind:string}):void}
  layout:{selectPanel(id:string|null):void}
}

export function isMarkdownFile(path:string){return /\.(md|markdown)$/i.test(path)}
function absolute(path:string){return /^(?:[A-Za-z]:)?\//.test(path)}
export function containingFolderAction(path:string,openDirectory?:FileActions['openDirectory']){
  const file=path.replaceAll('\\','/')
  if(!openDirectory||!absolute(file))return
  const parent=file.slice(0,file.lastIndexOf('/'))
  return ()=>openDirectory(/^(?:[A-Za-z]:)?$/.test(parent)?parent+'/':parent)
}

export function fileActions(ctx:{get(name:string):unknown}){
  const service=<K extends keyof Services>(key:K)=>ctx.get(key) as Services[K]|undefined
  function matchingWorkspace(root:string,workspaceId?:string){
      const workspaces=service('workspaces')
      if(!workspaces)return
      const current=service('uiSession')?.adapter.current.getSnapshot().key
      if(workspaceId)return workspaces.list.getSnapshot().items.find(w=>w.workspaceId===workspaceId)
      const candidates=workspaces.list.getSnapshot().items.filter(w=>{
        const base=w.path.replaceAll('\\','/').replace(/\/+$/,'')
        return !!base&&(root===base||root.startsWith(base+'/'))
      }).sort((a,b)=>b.path.length-a.path.length)
      return candidates.find(w=>current&&w.sessionIds.includes(current))??candidates[0]
  }
  return {
    async pickDirectory(){
      // The desktop bridge uses Electron's openDirectory + createDirectory dialog.
      const desktop=(globalThis as typeof globalThis & {
        __DSH_DIRECTORY_PICKER__?:{pick():Promise<string|null>}
      }).__DSH_DIRECTORY_PICKER__
      const path=desktop ? await desktop.pick() : await service('uiWorkspace')?.pickDirectory()
      if(path===null)return null
      const root=path?.replaceAll('\\','/')
      if(!root||!absolute(root))throw Error('Directory picker unavailable')
      return root
    },
    currentWorkspaceId(){
      const current=service('uiSession')?.adapter.current.getSnapshot().key
      return current ? service('workspaces')?.list.getSnapshot().items.find(w=>w.sessionIds.includes(current))?.workspaceId : undefined
    },
    async openWorkspace(id:string){
      const navigation=service('uiWorkspace')
      if(!navigation || !service('workspaces')?.list.getSnapshot().items.some(w=>w.workspaceId===id))throw Error('Workspace unavailable')
      await navigation.openWorkspace(id)
    },
    needsWorkspace(root:string,workspaceId?:string){return !workspaceId&&absolute(root)&&!matchingWorkspace(root)},
    async openDirectory(path:string){
      if(!absolute(path))return false
      const desktop=service('remote.desktopFiles')??service('remote')?.desktopFiles
      if(!desktop)throw Error('Desktop service unavailable')
      const result=await desktop.open({path})
      if(!result.ok)throw Error(result.error?.message??'Desktop unavailable')
      return true
    },
    async edit(root:string,path:string,allowAdd:boolean,workspaceId?:string){
      if(!isMarkdownFile(path))return 'unavailable'
      const editor='transo-markdown-editor'
      const workspaces=service('workspaces')
      const navigation=service('uiWorkspace')
      const sidebar=service('sidebarRight')
      const layout=service('layout')
      if(!absolute(root)||!workspaces||!navigation||!sidebar||!layout||!service('sidebarRightTabs')?.get(editor))return 'unavailable'
      const current=service('uiSession')?.adapter.current.getSnapshot().key
      const existing=matchingWorkspace(root,workspaceId)
      if(!existing&&!allowAdd)return 'workspace-required'
      const workspace=existing??await workspaces.create({path:root})
      const key=current&&workspace.sessionIds?.includes(current)?current:await navigation.connectWorkspace(workspace.workspaceId)
      if(!key)return 'unavailable'
      const encoded=(root+'/'+path).split('/').map(part=>encodeURIComponent(part).replace(/%3A/gi,':')).join('/')
      if(current===key)layout.selectPanel(null)
      else {
        navigation.openSession(key)
        // Allow the newly selected workspace to mount its sidebar before opening the editor.
        await new Promise<void>(done=>requestAnimationFrame(()=>done()))
        if(service('uiSession')?.adapter.current.getSnapshot().key!==key)return 'unavailable'
      }
      try{
        sidebar.openResource('dsh-resource://file/session/'+encodeURIComponent(key)+'/'+encoded,{kind:editor})
      }catch(error){
        layout.selectPanel('transo-experiment-tracker')
        throw error
      }
      return 'opened'
    }
  }
}
export type FileActions=ReturnType<typeof fileActions>
