import {useEffect,useRef,useState} from 'react'
import {Check,Clock3,History,Minus,Pause,Play,Plus,RotateCcw,Sparkles,Timer,Undo2} from 'lucide-react'
import {useApp} from './app-state.jsx'
import {Add,Button,Empty,Form,IconButton,Input,LinkRow,PageTitle,Progress,Ring,Section,Segments,Select,TextArea,values,fx} from './common.jsx'
import {clockText,dateKey,duration} from '../domain/dates.ts'
import {elapsed} from '../domain/activity.ts'
import {changeCount,deleteCountEntries,finishTimer,resetTimer,saveCount,saveCountEntry,saveSession,startTimer,toggleTimer} from '../data/activity.ts'
import {remove,write} from '../data/db.ts'
import {countPurposes} from './tasks.jsx'

const modes=[['pomo','番茄钟'],['up','正计时'],['down','倒计时']]
function useClock(enabled){
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{
    setNow(Date.now())
    if(!enabled)return
    const update=()=>setNow(Date.now())
    const interval=setInterval(update,250)
    window.addEventListener('focus',update)
    document.addEventListener('visibilitychange',update)
    return ()=>{clearInterval(interval);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update)}
  },[enabled])
  return now
}
function foregroundSignal(){
  if(document.visibilityState!=='visible')return
  navigator.vibrate?.(120)
}
export function Focus({taskId:initialTask='',goalId:initialGoal=''}) {
  const app=useApp()
  const {data,go,run,toast,confirm}=app
  const settings=data.settings[0]
  const [mode,setMode]=useState('pomo')
  const [minutes,setMinutes]=useState(settings?.pomo||25)
  const [rest,setRest]=useState(settings?.breakMinutes||5)
  const [taskId,setTask]=useState(initialTask)
  const [goalId,setGoal]=useState(initialGoal)
  const [canRest,setCanRest]=useState(false)
  const timer=data.timer[0]
  const running=!!timer&&timer.runningAt!==null
  const now=useClock(running)
  const spent=timer?elapsed(timer,now):0
  const end=!!timer?.limit&&spent>=timer.limit
  const signal=useRef(false)
  useEffect(()=>{
    if(end&&!signal.current){signal.current=true;foregroundSignal()}
    if(!end)signal.current=false
  },[end])
  const show=timer?.limit?Math.ceil(Math.max(0,timer.limit-spent)/1000)*1000:timer?spent:(mode==='up'?0:Number(minutes)*60000)
  const pct=timer?.limit?Math.min(1,spent/timer.limit):0
  const chosen=data.tasks.find(x=>x.id===(timer?.taskId||taskId))
  const start=(resting=false)=>run(async()=>{
    const limit=(resting?Number(rest):mode==='up'?0:Number(minutes))*60000
    if(!Number.isFinite(limit)||limit>1440*60000||((resting||mode!=='up')&&limit<60000))throw new Error('计时范围为 1–1440 分钟')
    await startTimer({mode:resting?'rest':mode,limit,rest:Number(rest)*60000,taskId:resting?'':taskId,goalId:resting?'':goalId,
      projectId:'',categoryId:'',notes:''})
    setCanRest(false)
  })
  return <>
    <PageTitle title="专注" subtitle="为手上的事，留一段完整的时间。" action={<IconButton label="专注历史" icon={History} onClick={()=>go('sessions')}/>}/>
    <Segments options={modes} value={timer?.mode||mode} onChange={key=>{if(!timer){setMode(key);setCanRest(false)}}} label="计时模式"/>
    <section className="focus-hero aurora">
      <span className="eyebrow"><Sparkles size={15}/>{timer?.mode==='rest'?'休息中':chosen?.name||'专注时段'}</span>
      <Ring rate={pct}><strong className="clock" role="timer">{clockText(show)}</strong><span>{end?'时段已结束':timer?(running?'计时进行中':'已暂停'):'准备开始'}</span></Ring>
      <div className="focus-controls">
        {timer?<>{!end&&<Button onClick={()=>run(()=>toggleTimer())}>{running?<Pause size={19}/>:<Play size={19}/>} {running?'暂停':'继续'}</Button>}
          <Button kind={end?'primary':'soft'} onClick={()=>run(async()=>{
            const actual=await finishTimer()
            if(timer.mode==='pomo'&&actual)setCanRest(true)
            toast(timer.mode==='rest'?'休息已结束':actual?'专注记录已保存':'计时已结束')
          })}><Check size={19}/>{timer.mode==='rest'?'结束休息':'结束并保存'}</Button>
          <IconButton label="重置计时" icon={RotateCcw} onClick={()=>confirm('重置当前计时','这次尚未保存的计时会清除。',()=>resetTimer())}/></>
          :<><Button onClick={()=>start()}><Play size={19}/>开始专注</Button>{canRest&&<Button kind="soft" onClick={()=>start(true)}>开始休息</Button>}</>}
      </div>
    </section>
    {!timer&&<Section title="计时设置"><div className="glass panel form-grid">
      {mode!=='up'&&<Input label="专注分钟" type="number" value={minutes} min="1" max="1440" onChange={e=>setMinutes(e.target.value)}/>}
      {mode==='pomo'&&<Input label="休息分钟" type="number" value={rest} min="1" max="1440" onChange={e=>setRest(e.target.value)}/>}
      <Select label="关联任务" items={fx(data.tasks.filter(x=>!x.deleted&&!x.archived))} value={taskId} onChange={e=>setTask(e.target.value)}/>
      <Select label="关联目标" items={fx(data.goals.filter(x=>!x.archived))} value={goalId} onChange={e=>setGoal(e.target.value)}/>
    </div></Section>}
    <p className="quiet">锁屏或离开后会恢复计时状态。iPhone 在后台或锁屏时无法保证提示。</p>
    <div className="glass list"><LinkRow title="自定义计数器" sub="记录练习与累计次数" icon={Plus} tone="violet" onClick={()=>go('counter')}/>
      <LinkRow title="专注历史与补录" icon={History} tone="mint" onClick={()=>go('sessions')}/></div>
  </>
}
function SessionForm({record}){
  const {data,close,toast,today}=useApp()
  return <Form submit={async f=>{
    const r=values(f)
    const task=data.tasks.find(x=>x.id===r.taskId)
    const same=record?.taskId===r.taskId
    const startedAt=record?.day===r.day?record.startedAt:new Date(r.day+'T12:00:00').getTime()
    await saveSession({...r,startedAt,ms:Number(r.minutes)*60000,projectId:task?.projectId||(same?record.projectId:''),
      categoryId:task?.categoryId||(same?record.categoryId:''),mode:record?.mode||'manual',goalId:r.goalId||task?.goalId||''},record?.id)
    close();toast('专注记录已保存')
  }}><div className="form-grid">
    <Input label="日期" type="date" name="day" defaultValue={record?.day||today} required/>
    <Input label="实际分钟" type="number" name="minutes" min="0.01" step="any" defaultValue={record?Number((record.ms/60000).toFixed(4)):25} required/>
    <Select label="任务" items={fx(data.tasks.filter(x=>!x.deleted||x.id===record?.taskId))} name="taskId" defaultValue={record?.taskId}/>
    <Select label="目标" items={fx(data.goals)} name="goalId" defaultValue={record?.goalId}/>
    <TextArea label="备注" name="notes" defaultValue={record?.notes}/>
  </div></Form>
}
export function SessionHistory(){
  const {data,back,open,confirmDelete,close}=useApp()
  const rows=data.sessions.slice().sort((a,b)=>b.day.localeCompare(a.day)||b.createdAt-a.createdAt)
  return <><PageTitle title="专注历史" subtitle="跨午夜的时长归入开始计时的本地日期。" back={back} action={<Add label="手动补录专注" onClick={()=>open('手动补录',<SessionForm/>)}/>}/>
    {!rows.length?<Empty title="还没有专注记录" icon={Clock3} action={<Button kind="soft" onClick={()=>open('手动补录',<SessionForm/>)}>补录时长</Button>}/>:<div className="glass list">{rows.map(r=><LinkRow key={r.id} icon={Clock3} title={duration(r.ms/60000)} sub={r.day+(r.notes?' · '+r.notes:'')} onClick={()=>open('编辑专注记录',<>
      <SessionForm record={r}/><Button kind="danger" onClick={()=>confirmDelete('删除专注记录','统计与目标进度会重新计算。',async()=>{await remove('sessions',r.id);close()})}>删除记录</Button>
    </>)}/>)}</div>}</>
}
function CounterForm({counter,selected}){
  const {data,close}=useApp()
  return <Form submit={async f=>{
    const r=values(f)
    const row=await write('counters',{name:r.name.trim(),step:Number(r.step),target:Number(r.target||0),goalId:r.goalId,purpose:r.purpose},counter?.id)
    selected?.(row.id);close()
  }}><div className="form-grid"><Input label="计数器名称" name="name" required wide defaultValue={counter?.name}/>
    <Input label="快捷增量" type="number" name="step" min="1" defaultValue={counter?.step||108} required/>
    <Input label="每日目标" type="number" name="target" min="0" defaultValue={counter?.target||0}/>
    <Select label="长期目标" name="goalId" items={fx(data.goals)} defaultValue={counter?.goalId}/>
    <Select label="计数用途" name="purpose" items={countPurposes} defaultValue={counter?.purpose}/>
  </div></Form>
}
function QuickCount({value,operation}){
  const {close}=useApp()
  const [op,setOp]=useState('add')
  return <Form submit={async f=>{
    const amount=Number(f.get('amount'))
    await operation(op==='set'?amount-value:op==='subtract'?-amount:amount)
    close()
  }}><Segments options={[[ 'add','增加'],['subtract','减少'],['set','修正为']]} value={op} onChange={setOp}/>
    <Input label="次数" name="amount" type="number" min="0" step="1" required/>
  </Form>
}
export function CounterPage({taskId=''}) {
  const {data,back,open,run,confirm,confirmDelete,go,today,toast}=useApp()
  const [selected,setSelected]=useState(data.counters[0]?.id||'')
  const task=data.tasks.find(x=>x.id===taskId)
  const counter=data.counters.find(x=>x.id===selected)||data.counters[0]
  const id=task?'':counter?.id||''
  const draft=data.drafts.find(x=>x.id===(task?'task:'+task.id:'counter:'+id))
  const goal=task?.goalId||counter?.goalId||''
  const total=draft?.total||0
  const history=data.counts.filter(x=>task?x.taskId===task.id:x.counterId===id)
  const accumulated=history.reduce((s,x)=>s+x.amount,0)
  const day=(task?.day||today)
  const todayTotal=history.filter(x=>x.day===day).reduce((s,x)=>s+x.amount,0)
  const target=task?.target||counter?.target||0
  const change=delta=>changeCount(id,task?.id||'',goal,delta)
  return <><PageTitle title="计数器" subtitle={task?.name||'把每一次练习都记下来。'} back={back} action={<Add label="新增计数器" onClick={()=>open('新建计数器',<CounterForm selected={setSelected}/>)}/>}/>
    {!task&&!counter?<Empty title="还没有计数器" text="创建一个计数器，设定快捷增量和每日目标。" icon={Plus}
      action={<Button onClick={()=>open('新建计数器',<CounterForm selected={setSelected}/>)}>新建计数器</Button>}/>:<>
        {!task&&<div className="toolbar"><Select label="当前计数项目" items={data.counters.map(x=>[x.id,x.name])} value={id} onChange={e=>setSelected(e.target.value)}/>
          <Button kind="soft" onClick={()=>open('编辑计数器',<><CounterForm counter={counter}/><Button kind="danger" onClick={()=>confirmDelete('删除计数器','历史记录会保留，可在计数历史中查看。',()=>remove('counters',counter.id))}>删除计数器</Button></>)}>编辑</Button></div>}
        <div className="counter-hero aurora">
          <span className="eyebrow">当前计数</span>
          <button className="count-pad" onClick={()=>run(()=>change(1))} aria-label="加 1"><strong>{total.toLocaleString()}</strong><span><Plus size={17}/> 轻触计数</span></button>
          <div className="metrics small"><span>{task?'任务当日':'今日已保存'}<b>{todayTotal.toLocaleString()}</b></span><span>累计<b>{accumulated.toLocaleString()}</b></span><span>每日目标<b>{target?target.toLocaleString():'—'}</b></span></div>
          {target>0&&<Progress rate={(todayTotal+total)/target}/>}
        </div>
        <div className="button-grid three"><Button kind="soft" onClick={()=>run(()=>change(-1))}><Minus size={17}/>减 1</Button>
          <Button kind="soft" onClick={()=>run(()=>change(counter?.step||108))}>+{counter?.step||108}</Button>
          <Button kind="soft" onClick={()=>open('批量录入或修正',<QuickCount value={total} operation={change}/>)}>批量录入</Button>
          <Button kind="soft" disabled={!draft?.changes.length} onClick={()=>run(()=>change('undo'))}><Undo2 size={16}/>撤销</Button>
          <Button kind="soft" disabled={!total} onClick={()=>confirm('重置当前计数','已经保存的累计记录会保留。',()=>change('reset'))}>重置</Button>
          <Button disabled={!total} onClick={()=>run(async()=>{const n=await saveCount(id,task?.id||'');toast(n?'已保存 '+n.toLocaleString()+' 次':'暂无新计数')})}>保存</Button></div>
      </>}
    <div className="glass list"><LinkRow icon={History} title="计数历史与补录" onClick={()=>go('counts',task?{taskId:task.id}:counter?{counterId:counter.id}:{})}/></div>
  </>
}
function CountForm({record,taskId,counterId}){
  const {data,close,today}=useApp()
  const purpose=record?.purpose||data.tasks.find(x=>x.id===taskId)?.countPurpose||data.counters.find(x=>x.id===counterId)?.purpose||'general'
  return <Form submit={async f=>{
    const r=values(f)
    const task=data.tasks.find(x=>x.id===r.taskId)
    const counter=data.counters.find(x=>x.id===r.counterId)
    await saveCountEntry({...r,amount:Number(r.amount),goalId:r.goalId||task?.goalId||counter?.goalId||'',projectId:task?.projectId||''},record?.id)
    close()
  }}><div className="form-grid">
    <Input label="日期" type="date" name="day" required defaultValue={record?.day||today}/>
    <Input label="次数" type="number" name="amount" min="1" required defaultValue={record?.amount}/>
    <Select label="计数器" name="counterId" items={fx(data.counters)} defaultValue={record?.counterId||counterId}/>
    <Select label="任务" name="taskId" items={fx(data.tasks.filter(x=>!x.deleted))} defaultValue={record?.taskId||taskId}/>
    <Select label="目标" name="goalId" items={fx(data.goals)} defaultValue={record?.goalId} wide/>
    <Select label="计数用途" name="purpose" items={countPurposes} defaultValue={purpose} wide/>
    <TextArea label="备注" name="notes" defaultValue={record?.notes}/>
  </div></Form>
}
export function CountHistory({taskId,counterId}){
  const {data,back,open,confirmDelete,close}=useApp()
  const [all,setAll]=useState(!taskId&&!counterId)
  const records=data.counts.filter(x=>all||(taskId?x.taskId===taskId:x.counterId===counterId)).sort((a,b)=>b.day.localeCompare(a.day)||b.createdAt-a.createdAt)
  return <><PageTitle title="计数历史" back={back} action={<Add label="补录次数" onClick={()=>open('补录次数',<CountForm taskId={taskId} counterId={counterId}/>)}/>}/>
    {(taskId||counterId)&&<Segments options={[[false,'当前项目'],[true,'全部记录']]} value={all} onChange={setAll}/>}
    {records.length?<div className="glass list">{records.map(r=><LinkRow key={r.id} title={r.amount.toLocaleString()+' 次'} sub={r.day+' · '+(data.counters.find(x=>x.id===r.counterId)?.name||data.tasks.find(x=>x.id===r.taskId)?.name||'计数记录')} onClick={()=>open('编辑计数记录',<>
      <CountForm record={r}/><Button kind="danger" onClick={()=>confirmDelete('删除累计记录','将从总计和关联目标移除 '+r.amount+' 次。',async()=>{await deleteCountEntries([r.id]);close()})}>删除记录</Button>
    </>)}/>)}</div>:<Empty title="还没有已保存的计数"/>}</>
}
