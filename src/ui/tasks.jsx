import {useEffect,useState} from 'react'
import {ArrowRight,CalendarDays,Check,ChevronDown,Clock3,Ellipsis,ListChecks,NotebookPen,Plus,RotateCcw,Sparkles,Sun,Timer,Waypoints,Zap} from 'lucide-react'
import {useApp} from './app-state.jsx'
import {Add,Button,CheckField,DragHandle,Empty,Form,IconButton,Input,PageTitle,Ring,Section,Segments,Select,Stepper,TextArea,ToggleCheck,values,fx} from './common.jsx'
import {dateKey,duration,plusDays,weekStart,weekday} from '../domain/dates.ts'
import {completion,conflicts,visibleTasks} from '../domain/schedule.ts'
import {makeId} from '../domain/model.ts'
import {db,patchSetting} from '../data/db.ts'
import {materialize,moveTasks,reorderTasks,saveTask,updateTask} from '../data/planning.ts'

export const taskLabels={todo:'待完成',doing:'进行中',done:'已完成',paused:'已暂停',skipped:'已跳过',cancelled:'已取消'}
export const kinds=[['check','普通任务'],['timer','计时任务'],['count','计数任务']]
export const countPurposes=[['general','普通计数'],['recitation','念诵']]
const modes=[['normal','正常'],['low','低精力'],['rest','休息']]
const ruleOptions=[['','仅当天'],['daily','每天'],['weekdays','指定星期'],['weekly','每周'],['monthly','每月'],['interval','每隔几天']]
export const taskDefaults=(day)=>({name:'',categoryId:'',projectId:'',goalId:'',day,start:'',end:'',estimate:30,priority:'normal',kind:'check',target:1,auto:true,optional:false,notes:'',subtasks:[]})
export function ruleFromForm(data, start) {
  return data.repeat ? {kind:data.repeat,start:data.ruleStart||start,end:data.ruleEnd||undefined,every:Number(data.every||1),
    days:String(data.days||'').split(/[、,，\s]/).filter(Boolean).map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<7)} : undefined
}
export function RuleFields({rule,day,habit=false}) {
  const [repeat,setRepeat]=useState(rule?.kind||(habit?'daily':''))
  return <>
    <Select label="重复周期" name="repeat" value={repeat} onChange={e=>setRepeat(e.target.value)} items={habit?ruleOptions.slice(1):ruleOptions} wide/>
    {repeat&&<><Input label="重复开始" name="ruleStart" type="date" defaultValue={rule?.start||day}/>
      <Input label="重复结束" name="ruleEnd" type="date" defaultValue={rule?.end||''}/>
      {repeat==='interval'&&<Input label="间隔天数" type="number" name="every" min="1" defaultValue={rule?.every||2} required/>}
      {repeat==='weekdays'&&<Input label="星期（周日为 0）" name="days" wide defaultValue={(rule?.days||[1,2,3,4,5]).join(',')}/>}
    </>}
  </>
}
export function TaskEditor({task,day,templateItem,onTemplateSave}) {
  const {data,close,toast}=useApp()
  const f=task||templateItem?.fields||taskDefaults(day)
  const rule=data.series.find(x=>x.id===task?.seriesId)?.rule||templateItem?.rule
  const [kind,setKind]=useState(f.kind)
  const [warning,setWarning]=useState('')
  const confirmed=useState(()=>new Set())[0]
  return <Form submit={async form=>{
    const raw=values(form)
    const subtasks=String(raw.subtasks).split('\n').map(x=>x.trim()).filter(Boolean).map(name=>f.subtasks.find(x=>x.name===name)||{id:makeId(),name,done:false})
    const fields={...taskDefaults(raw.day),...Object.fromEntries(['name','categoryId','projectId','goalId','day','start','end','priority','notes'].map(k=>[k,String(raw[k]||'').trim()])),
      estimate:Number(raw.estimate||0),kind,target:Number(raw.target||1),countPurpose:raw.countPurpose||'general',auto:form.has('auto'),optional:form.has('optional'),subtasks}
    const repeats=ruleFromForm(raw,fields.day)
    if(onTemplateSave){onTemplateSave({fields,rule:repeats});return}
    const existing=await db.data('tasks').where('day').equals(fields.day).toArray()
    const clashes=conflicts(fields,existing,task?.id).filter(x=>x.start&&fields.start)
    const plan=existing.filter(x=>x.id!==task?.id&&!x.deleted&&!x.archived&&!['cancelled','skipped'].includes(x.state)).reduce((s,x)=>s+x.estimate,fields.estimate)
    const key=[fields.day,fields.start,fields.end,fields.estimate,clashes.map(x=>x.id).join()].join('|')
    if ((clashes.length||plan>600)&&!confirmed.has(key)) {
      confirmed.add(key)
      setWarning([clashes.length?'时间可能与 '+clashes.map(x=>x.name).join('、')+' 重叠。':'', plan>600?'当天预计安排超过 10 小时。':'','可以再次保存以保留安排。'].filter(Boolean).join(' '))
      return
    }
    await saveTask(fields,repeats,task,raw.scope||'current')
    await materialize(fields.day,fields.day)
    close();toast('任务已保存')
  }}>
    <div className="form-grid">
      <Input label="任务名称" name="name" placeholder="今天想完成什么？" defaultValue={f.name} required wide/>
      <Select label="完成方式" name="kind" items={kinds} value={kind} onChange={e=>setKind(e.target.value)}/>
      <Input label="任务日期" type="date" name="day" defaultValue={f.day||day} required/>
      <Input label="开始时间" type="time" name="start" defaultValue={f.start}/>
      <Input label="结束时间" type="time" name="end" defaultValue={f.end}/>
      <Input label="预计分钟" type="number" min="0" max="1440" name="estimate" defaultValue={f.estimate}/>
      <Select label="优先级" name="priority" defaultValue={f.priority} items={[[ 'normal','普通'],['high','重点'],['low','较低']]}/>
      <Select label="分类" name="categoryId" items={fx(data.categories)} defaultValue={f.categoryId}/>
      <Select label="所属项目" name="projectId" items={fx(data.projects.filter(x=>!x.archived||x.id===f.projectId))} defaultValue={f.projectId}/>
      <Select label="关联目标" name="goalId" items={fx(data.goals.filter(x=>!x.archived||x.id===f.goalId))} defaultValue={f.goalId} wide/>
      {kind==='count'&&<><Input label="目标次数" type="number" name="target" min="1" defaultValue={f.target} required/><Select label="计数用途" name="countPurpose" defaultValue={f.countPurpose} items={countPurposes}/><CheckField name="auto" defaultChecked={f.auto}>达标后自动完成</CheckField></>}
      <CheckField name="optional" defaultChecked={f.optional}>设为选做任务</CheckField>
    </div>
    <details className="form-details" open={!!rule||undefined}><summary>重复规则与任务详情</summary><div className="form-grid">
      <RuleFields rule={rule} day={f.day||day}/>
      {task?.seriesId&&<Select label="更新范围" name="scope" items={[[ 'current','仅当前任务'],['future','当前及未来'],['all','整个重复系列']]} wide/>}
      <TextArea label="子任务（每行一项）" name="subtasks" defaultValue={f.subtasks.map(x=>x.name).join('\n')}/>
      <TextArea label="备注" name="notes" defaultValue={f.notes}/>
    </div></details>
    {warning&&<p className="notice" role="status">{warning}</p>}
  </Form>
}
export function openTask(app,task,day){app.open(task?'编辑任务':'新增任务',<TaskEditor task={task} day={day}/>)}
function TaskActions({task}) {
  const app=useApp()
  const {close,run,confirmDelete,go,data}=app
  return <div className="stack">
    {task.subtasks.length>0&&<div className="glass panel stack">{task.subtasks.map(s=><CheckField key={s.id} checked={s.done} onChange={()=>run(async()=>{
      const latest=await db.data('tasks').get(task.id)
      await updateTask(task.id,{subtasks:latest.subtasks.map(x=>x.id===s.id?{...x,done:!x.done}:x)})
      app.open(task.name,<LiveTaskActions id={task.id}/>)
    })}>{s.name}</CheckField>)}</div>}
    <div className="button-grid">
      <Button onClick={()=>openTask(app,task,task.day)}>编辑任务</Button>
      {task.kind==='timer'&&<Button kind="soft" onClick={()=>{close();go('focus',{taskId:task.id})}}>开始计时</Button>}
      {task.kind==='count'&&<Button kind="soft" onClick={()=>{close();go('counter',{taskId:task.id})}}>快速计数</Button>}
      {Object.entries(taskLabels).filter(([key])=>key!==task.state).map(([key,label])=><Button key={key} kind="soft" onClick={()=>run(async()=>{await updateTask(task.id,{state:key});close()},label)}>{label}</Button>)}
      <Button kind="soft" onClick={()=>app.open('顺延任务',<MoveEditor selected={[task.id]} day={task.day}/>)}>顺延</Button>
      <Button kind="soft" onClick={()=>run(async()=>{await updateTask(task.id,{archived:!task.archived});close()},task.archived?'已取消归档':'任务已归档')}>{task.archived?'取消归档':'归档'}</Button>
      <Button kind="danger" onClick={()=>confirmDelete('删除任务','任务将从计划移除，关联的计时和计数历史会保留。',async()=>{await updateTask(task.id,{deleted:true});close()})}>删除任务</Button>
    </div>
    {(data.sessions.some(x=>x.taskId===task.id)||data.counts.some(x=>x.taskId===task.id))&&<p className="muted">此任务已有投入记录，可在专注历史或计数历史中修改。</p>}
    {task.notes&&<p className="note-text">{task.notes}</p>}
  </div>
}
function LiveTaskActions({id}) {
  const {data}=useApp()
  const task=data.tasks.find(x=>x.id===id)
  return task&&<TaskActions task={task}/>
}
export function TaskList({tasks,select,selected=[]}) {
  const app=useApp()
  const {data,go,run,open}=app
  return <div className="task-list">{tasks.map(task=>{
    const category=data.categories.find(x=>x.id===task.categoryId)
    const count=data.counts.filter(x=>x.taskId===task.id).reduce((s,x)=>s+x.amount,0)
    const minutes=Math.round(data.sessions.filter(x=>x.taskId===task.id).reduce((s,x)=>s+x.ms,0)/60000)
    const sub=task.subtasks.filter(x=>x.done).length
    return <article className={'task-row '+(task.start?'timed ':'')+(task.state==='done'?'completed':'')} key={task.id} data-sort-id={task.id}>
      {task.start&&<div className="time-label">{task.start}<span/></div>}
      <div className="task-card glass">
        {select?<ToggleCheck label={'选择 '+task.name} done={selected.includes(task.id)} onClick={()=>select(task.id)}/>:<ToggleCheck label={(task.state==='done'?'取消完成 ':'完成 ')+task.name} done={task.state==='done'} onClick={()=>run(()=>updateTask(task.id,{state:task.state==='done'?'todo':'done'}))}/>}
        <button className="task-content" onClick={()=>open(task.name,<LiveTaskActions id={task.id}/>)}>
          <strong>{task.name}</strong>
          <small>{category&&<span className="category-dot" style={{background:category.color}}/>}{[category?.name,task.estimate?duration(task.estimate):null,
            task.kind==='count'?count.toLocaleString()+'/'+task.target.toLocaleString():minutes?'实投 '+minutes+' 分':null,task.subtasks.length?sub+'/'+task.subtasks.length+' 子任务':null,
            task.state!=='todo'&&taskLabels[task.state],task.priority==='high'?'重点':null].filter(Boolean).join(' · ')||'待完成'}</small>
        </button>
        {!select&&task.kind!=='check'&&<IconButton label={task.kind==='timer'?'计时 '+task.name:'计数 '+task.name} icon={task.kind==='timer'?Timer:Plus} onClick={()=>go(task.kind==='timer'?'focus':'counter',{taskId:task.id})}/>}
        {!select&&!task.start&&<DragHandle label={task.name} id={task.id} onReorder={(a,b)=>run(()=>reorderTasks(a,b))}/>}
      </div>
    </article>
  })}</div>
}
function MoveEditor({selected,day}) {
  const {close,toast}=useApp()
  return <Form submit={async form=>{
    const target=String(form.get('day'))
    await materialize(target,target)
    const n=await moveTasks(selected,target)
    close();toast('已顺延 '+n+' 项'+(n<selected.length?'，重复或不可顺延的任务已保留':''))
  }} label="确认顺延"><Input label="新日期" type="date" name="day" min={plusDays(day,1)} defaultValue={plusDays(day,1)} required/></Form>
}
export function WeekStrip({day,onChange,showControls=true}) {
  const {data,today}=useApp()
  const base=weekStart(day)
  useEffect(()=>{void materialize(base,plusDays(base,6)).catch(()=>{})},[base])
  return <div className="week-wrap">
    {showControls&&<div className="week-title"><strong>{Number(day.slice(5,7))}月日历</strong><Stepper label="周" previous={()=>onChange(plusDays(day,-7))} next={()=>onChange(plusDays(day,7))}>
      <button className="text-btn" onClick={()=>onChange(today)}>回到今天</button>
    </Stepper></div>}
    <div className="week-strip">{Array.from({length:7},(_,i)=>plusDays(base,i)).map(d=>{
      const list=visibleTasks(data.tasks,d)
      const has=!!list.length
      return <button key={d} aria-label={d} aria-pressed={d===day} className={(d===day?'pick ':'')+(d===today?'today':'')} onClick={()=>onChange(d)}>
        <small>{weekday(d)}</small><strong>{Number(d.slice(-2))}</strong><i className={has?(list.every(x=>x.state==='done')?'done':'has'):''}/>
      </button>
    })}</div>
  </div>
}
export function Today() {
  const app=useApp()
  const {data,today,day,setDay,go,open,run}=app
  const [select,setSelect]=useState(false)
  const [selected,setSelected]=useState([])
  const [closed,setClosed]=useState(true)
  const mode=data.settings[0]?.modes?.[day]||'normal'
  const tasks=visibleTasks(data.tasks,day)
  const active=tasks.filter(x=>x.state!=='done'&&(mode!=='low'||!x.optional))
  const done=tasks.filter(x=>x.state==='done')
  const optional=mode==='low'?tasks.filter(x=>x.optional&&x.state!=='done'):[]
  const stat=completion(tasks,mode)
  const spent=data.sessions.filter(x=>x.day===day).reduce((s,x)=>s+x.ms,0)
  const rate=stat.total?stat.done/stat.total:0
  const focus=active.find(x=>x.priority==='high'&&['todo','doing','paused'].includes(x.state))
  const onSelect=id=>setSelected(items=>items.includes(id)?items.filter(x=>x!==id):[...items,id])
  return <>
    <PageTitle eyebrow={day+'  ·  星期'+weekday(day)} title={day===today?(data.settings[0]?.name?data.settings[0].name+'，你好':'今日'):'当日日课'} subtitle={day===today?'安排今天，从一件重要的事开始。':undefined}
      action={<Add label="新增任务" onClick={()=>openTask(app,null,day)}/>}/>
    <WeekStrip day={day} onChange={value=>{setDay(value);setSelected([])}}/>
    <section className="today-hero aurora">
      <div className="hero-copy"><div className="eyebrow"><Sparkles size={14}/> 今日进度</div><strong>{stat.done}<span> / {stat.total} 项</span></strong><p>实际投入 {duration(spent/60000)}</p></div>
      <Ring rate={rate}><strong>{Math.round(rate*100)}<small>%</small></strong><span>完成率</span></Ring>
      <div className="hero-stats"><span><i className="stat-dot mint-dot"/>已完成 <b>{stat.done}</b></span><span><i className="stat-dot blue-dot"/>进行中 <b>{stat.doing}</b></span><span><i className="stat-dot violet-dot"/>待完成 <b>{stat.total-stat.doing-stat.done}</b></span></div>
    </section>
    <div className="quick-strip">
      {[[Timer,'快捷计时',()=>go('focus')],[Plus,'快捷计数',()=>go('counter')],[CalendarDays,'日程模板',()=>go('templates')],[Sun,'精力模式',()=>open('当日精力模式',<div className="stack"><p className="muted">低精力模式将选做任务折叠。休息模式将未完成任务移出完成率分母，任务仍可操作。</p><Segments options={modes} value={mode} onChange={v=>run(async()=>{const old=await db.data('settings').get('preferences');await patchSetting({modes:{...old?.modes,[day]:v}});app.close()},'精力模式已切换')}/></div>)]].map(([Icon,name,fn],i)=><button key={name} className="quick-action" onClick={fn}><span className={'row-icon '+['mint','blue','violet','peach'][i]}><Icon size={20}/></span><span>{name}</span></button>)}
    </div>
    {focus&&<Section title="当前重点"><div className="glass priority"><Zap size={20}/><button onClick={()=>open(focus.name,<LiveTaskActions id={focus.id}/>)}>{focus.name}</button><ArrowRight size={17}/></div></Section>}
    <Section title="时间轴" sub={mode==='rest'?'今天使用休息模式':undefined} action={
      <button className="text-btn" onClick={()=>{setSelect(!select);setSelected([])}}>{select?'取消选择':'选择顺延'}</button>}>
      {active.some(x=>x.start)?<TaskList tasks={active.filter(x=>x.start)} select={select?onSelect:null} selected={selected}/>:<Empty title="暂无定时安排" text="添加一个时间点，把事情放进今天的时间轴。" icon={Clock3} action={<Button kind="soft" onClick={()=>openTask(app,null,day)}><Plus size={17}/>添加任务</Button>}/>}
    </Section>
    <Section title="无固定时间待办" action={<IconButton label="添加待办" icon={Plus} onClick={()=>openTask(app,null,day)}/>}>
      {active.some(x=>!x.start)?<TaskList tasks={active.filter(x=>!x.start)} select={select?onSelect:null} selected={selected}/>:<p className="quiet">今天还没有无固定时间待办。</p>}
    </Section>
    {select&&<Button disabled={!selected.length} onClick={()=>open('顺延选定任务',<MoveEditor selected={selected} day={day}/>)}>顺延选定任务 {selected.length} 项</Button>}
    {optional.length>0&&<details className="fold"><summary>选做任务 · {optional.length} 项</summary><TaskList tasks={optional}/></details>}
    {done.length>0&&<Section title={'已完成 · '+done.length+' 项'} action={<IconButton label="展开或收起已完成" icon={closed?ChevronDown:Check} onClick={()=>setClosed(!closed)}/>}>{!closed&&<TaskList tasks={done}/>}</Section>}
    <button className="review-link glass" onClick={()=>go('journal',{day})}><span className="row-icon peach"><NotebookPen size={20}/></span><span><strong>每日复盘</strong><small>记下今天的收获与明日计划</small></span><ArrowRight size={17}/></button>
  </>
}
