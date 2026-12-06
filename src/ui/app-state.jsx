import {createContext,useContext,useEffect,useState} from 'react'
import {liveQuery} from 'dexie'
import {db,emptySnapshot,snapshot} from '../data/db.ts'
import {dateKey} from '../domain/dates.ts'

export const AppContext=createContext(null)
export const useApp=()=>useContext(AppContext)
export function useDatabase(){
  const [value,setValue]=useState({data:emptySnapshot,ready:false,error:''})
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    const sub=liveQuery(()=>snapshot()).subscribe({
      next:data=>setValue({data,ready:true,error:''}),
      error:error=>setValue(old=>({...old,error:error.message||'无法读取设备数据库'})),
    })
    return ()=>sub.unsubscribe()
  },[attempt])
  return {...value,retry:()=>{db.close();void db.open().catch(()=>{});retry(x=>x+1)}}
}
export function useToday(){
  const [day,setDay]=useState(dateKey)
  useEffect(()=>{
    const refresh=()=>setDay(dateKey())
    const poll=setInterval(refresh,30000)
    document.addEventListener('visibilitychange',refresh)
    window.addEventListener('focus',refresh)
    return ()=>{clearInterval(poll);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('focus',refresh)}
  },[])
  return day
}
export function usePwa(){
  const [state,setState]=useState({ready:false,waiting:false,error:false,enabled:import.meta.env.PROD&&'serviceWorker' in navigator})
  useEffect(()=>{
    if (!state.enabled)return
    let mounted=true
    const readiness=async ()=>{
      const registration=await navigator.serviceWorker.getRegistration()
      if(!mounted)return
      setState(s=>({...s,ready:!!(registration?.active&&navigator.serviceWorker.controller&&
        navigator.serviceWorker.controller.state==='activated'),waiting:!!registration?.waiting}))
    }
    const change=()=>void readiness()
    navigator.serviceWorker.addEventListener('controllerchange',change)
    navigator.serviceWorker.register(new URL('sw.js',window.location.href),{updateViaCache:'none'}).then(reg=>{
      const track=()=>reg.installing?.addEventListener('statechange',()=>{
        if(reg.installing?.state==='redundant'&&mounted)setState(s=>({...s,error:true}))
        void readiness()
      })
      reg.addEventListener('updatefound',track)
      track()
      void navigator.serviceWorker.ready.then(readiness)
      void readiness()
    }).catch(()=>mounted&&setState(s=>({...s,error:true})))
    return ()=>{mounted=false;navigator.serviceWorker.removeEventListener('controllerchange',change)}
  },[state.enabled])
  return {...state,apply:async()=>{
    const reg=await navigator.serviceWorker.getRegistration()
    if(!reg?.waiting)return
    navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true})
    reg.waiting.postMessage({type:'ACTIVATE_ZHIXING'})
  }}
}
