import {useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {BarChart3,CalendarDays,CalendarRange,Check,CloudOff,House,Timer,UserRound,X} from 'lucide-react'
import {AppContext,useDatabase,usePwa,useToday} from './ui/app-state.jsx'
import {Button,Empty,Sheet} from './ui/common.jsx'
import {Today} from './ui/tasks.jsx'
import {Archived,GoalDetail,Goals,HabitDetail,Habits,Plan,ProjectDetail,Projects,SeriesPage,Templates} from './ui/planning.jsx'
import {CounterPage,CountHistory,Focus,SessionHistory} from './ui/focus.jsx'
import {Stats} from './ui/stats.jsx'
import {Appearance,Backup,Categories,Cleanup,Exports,Journal,Mine,Profile,Settings} from './ui/mine.jsx'
import {Billing,LoanDetail,Loans} from './ui/loans.jsx'
import {Annual,Fees,MemberDetail,Members} from './ui/fees.jsx'
import './styles/base.css'
import './styles/features.css'

const nav=[
  ['today','今日',House],['plan','计划',CalendarDays],['focus','专注',Timer],['stats','统计',BarChart3],['mine','我的',UserRound],
]
const screens={
  today:Today,plan:Plan,focus:Focus,stats:Stats,mine:Mine,goals:Goals,goal:GoalDetail,projects:Projects,project:ProjectDetail,habits:Habits,habit:HabitDetail,
  templates:Templates,series:SeriesPage,archived:Archived,counter:CounterPage,counts:CountHistory,sessions:SessionHistory,profile:Profile,appearance:Appearance,
  settings:Settings,journal:Journal,wellness:props=><Journal {...props} wellness/>,categories:Categories,backup:Backup,export:Exports,cleanup:Cleanup,
  billing:Billing,loans:Loans,loan:LoanDetail,fees:Fees,members:Members,member:MemberDetail,annual:Annual,
}
const parents={goals:'plan',goal:'goals',projects:'plan',project:'projects',habits:'plan',habit:'habits',templates:'plan',series:'plan',archived:'plan',
  counter:'focus',counts:'counter',sessions:'focus',profile:'mine',appearance:'mine',settings:'mine',journal:'mine',wellness:'mine',categories:'mine',
  backup:'mine',export:'mine',cleanup:'mine',billing:'mine',loans:'billing',loan:'loans',fees:'billing',members:'fees',member:'members',annual:'fees'}
function readRoute(){
  const [path,query='']=location.hash.replace(/^#\/?/,'').split('?')
  return {name:Object.hasOwn(screens,path)?path:'today',params:Object.fromEntries(new URLSearchParams(query))}
}
function pageTab(name){
  return parents[name]?pageTab(parents[name]):name
}
function App(){
  const {data,ready,error,retry}=useDatabase()
  const today=useToday()
  const [day,setDay]=useState(today)
  const prevDay=useRef(today)
  const [route,setRoute]=useState(readRoute)
  const [modal,setModal]=useState(null)
  const modalKey=useRef(0)
  const [message,setMessage]=useState(null)
  const toastKey=useRef(0)
  const pwa=usePwa()
  const chosenTheme=data.settings[0]?.theme||'light'
  useEffect(()=>{
    const media=matchMedia('(prefers-color-scheme: dark)')
    const theme=()=>{const dark=chosenTheme==='dark'||(chosenTheme==='system'&&media.matches)
      document.documentElement.dataset.theme=dark?'dark':'light'
      document.querySelector('meta[name="theme-color"]').content=dark?'#162932':'#f3f8fb'
      document.documentElement.style.colorScheme=dark?'dark':'light'
    }
    theme();media.addEventListener('change',theme)
    return ()=>media.removeEventListener('change',theme)
  },[chosenTheme])
  useEffect(()=>{if(day===prevDay.current&&day!==today)setDay(today);prevDay.current=today},[today])
  useEffect(()=>{
    const change=()=>{setRoute(readRoute());setModal(null);window.scrollTo(0,0)}
    window.addEventListener('hashchange',change)
    return ()=>window.removeEventListener('hashchange',change)
  },[])
  useEffect(()=>{
    if(!message)return
    const id=setTimeout(()=>setMessage(null),message.action?8000:3200)
    return ()=>clearTimeout(id)
  },[message])
  const toast=(text,action)=>setMessage({text,action,id:++toastKey.current})
  const run=async(fn,text)=>{
    try{const result=await fn();if(text)toast(text);return result}
    catch(err){toast(err?.message||'操作失败，请重试')}
  }
  const close=()=>setModal(null)
  const open=(title,content)=>setModal({title,content,hash:location.hash,key:++modalKey.current})
  const confirm=(title,text,fn,{danger=true}={})=>setModal(old=>({title,hash:location.hash,key:++modalKey.current,parent:old,
    content:<><p className="confirm-text">{text}</p><div className="button-grid">
      <Button kind="soft" onClick={()=>setModal(old)}>取消</Button>
      <Button kind={danger?'danger':'primary'} onClick={()=>{close();void run(fn)}}>确认</Button>
    </div></>}))
  const confirmDelete=(title,text,fn)=>confirm(title,text,()=>confirm('再次确认删除','确认后，这项操作只能通过已有备份恢复。',fn))
  const go=(name,params={})=>{
    const query=new URLSearchParams(params).toString()
    const next='#/'+name+(query?'?'+query:'')
    if(location.hash===next){close();return}
    history.pushState({...history.state,zhixingPrevious:route.name},'',next)
    setRoute(readRoute());close();window.scrollTo(0,0)
  }
  const back=()=>{
    if(history.state?.zhixingPrevious){history.back();return}
    go(parents[route.name]||'today')
  }
  const Page=screens[route.name]||Today
  const context={data,route,today,day,setDay,go,back,open,close,confirm,confirmDelete,toast,run,pwa}
  const currentTab=pageTab(route.name)
  return <AppContext.Provider value={context}>
    <div className="app-shell">
      <header className="brand-bar"><button type="button" className="brand" aria-label="知行日课首页" onClick={()=>go('today')}>
        <span className="brand-mark"><CalendarRange size={16}/></span><span>知行日课</span></button>
        <button className={'offline-chip '+(pwa.ready?'ready':'')} onClick={()=>go('settings')} aria-label="查看离线状态">
          {pwa.ready?<Check size={14}/>:<CloudOff size={14}/>}
          {pwa.ready?'离线已就绪':pwa.error?'缓存失败':pwa.enabled?'准备离线资源':'本机模式'}</button>
      </header>
      <main className={'app-main screen-'+route.name} id="main" key={JSON.stringify(route)}>
        {error?<Empty title="本地数据库暂时无法打开" text={error} action={<Button onClick={retry}>重试</Button>}/>
          :ready?<Page {...route.params}/>:<div className="glass panel loading" role="status">正在打开本地数据…</div>}
      </main>
      <nav className="tab-bar" aria-label="底部导航">{nav.map(([name,label,Icon])=>
        <button key={name} type="button" aria-current={currentTab===name?'page':undefined} onClick={()=>go(name)}>
          <Icon size={21} strokeWidth={1.8}/><span>{label}</span></button>
      )}</nav>
    </div>
    {modal&&modal.hash===location.hash&&<Sheet key={'sheet-'+modal.key} title={modal.title} close={()=>setModal(modal.parent||null)}>{modal.content}</Sheet>}
    {message&&<div className="toast" role="status" key={'toast-'+message.id}><span>{message.text}</span>{message.action&&<button onClick={()=>{setMessage(null);void run(message.action,'已撤销')}}>撤销</button>}
      <button className="toast-x" aria-label="关闭提示" onClick={()=>setMessage(null)}><X size={15}/></button></div>}
  </AppContext.Provider>
}
createRoot(document.getElementById('root')).render(<App/>)
