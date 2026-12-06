import {useEffect,useState} from 'react'
import {Activity,BarChart3,Clock3,Sprout,Target} from 'lucide-react'
import {useApp} from './app-state.jsx'
import {Button,Empty,Input,PageTitle,Progress,Ring,Section,Segments} from './common.jsx'
import {Heatmap} from './planning.jsx'
import {daysBetween,duration,monthKey,plusDays,plusMonths,weekStart} from '../domain/dates.ts'
import {completion,habitStats} from '../domain/schedule.ts'
import {goalProgress} from '../domain/activity.ts'
import {materialize} from '../data/planning.ts'

function Bars({series}){
  const max=Math.max(1,...series.flatMap(d=>[d.planned,d.actual]))
  return <div className="chart-bars" role="img" aria-label={series.map(x=>x.label+' 计划 '+x.planned+' 分，实际 '+x.actual+' 分').join('；')}>
    {series.map(x=><div key={x.label} className="bar-group" title={x.label+' · 计划 '+x.planned+' 分 · 实际 '+x.actual+' 分'}><div className="bar-rails">
      <i style={{height:100*x.planned/max+'%'}}/><i style={{height:100*x.actual/max+'%'}}/></div><small>{x.label}</small></div>)}
  </div>
}
function LineChart({rows,fields}){
  const w=360,h=120
  const line=(key,max)=>rows.map((x,i)=>(rows.length===1?w/2:10+i*(w-20)/(rows.length-1))+','+(h-10-(h-20)*x[key]/max)).join(' ')
  return <svg className="lines" viewBox={'0 0 '+w+' '+h} role="img" aria-label={rows.map(r=>r.day+' '+fields.map(([key,name])=>name+' '+r[key]).join('、')).join('；')}>
    {[20,50,80,110].map(y=><path key={y} d={'M0 '+y+'H'+w} className="chart-grid"/>)}
    {fields.map(([key,name,color,max])=><g key={key}><title>{name}</title><polyline points={line(key,max)} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>
      {rows.map((x,i)=><circle key={x.day} cx={rows.length===1?w/2:10+i*(w-20)/(rows.length-1)} cy={h-10-(h-20)*x[key]/max} r="2.5" fill={color}/>)}</g>)}
  </svg>
}
export function Stats(){
  const {today,data,go}=useApp()
  const [period,setPeriod]=useState('week')
  const [start,setStart]=useState(weekStart(today))
  const [end,setEnd]=useState(today)
  const presets={day:today,week:weekStart(today),month:monthKey(today)+'-01',year:today.slice(0,4)+'-01-01'}
  const from=period==='custom'?start:presets[period]
  const to=period==='custom'?end:today
  const eligible=x=>x.day>=from&&x.day<=to
  let days=[]
  try {days=daysBetween(from,to,3660)} catch {}
  useEffect(()=>{if(days.length)void materialize(from,to).catch(()=>{})},[from,to])
  const tasks=data.tasks.filter(x=>eligible(x)&&!x.deleted&&!x.archived)
  const sessions=data.sessions.filter(eligible)
  const counts=data.counts.filter(eligible)
  const modes=data.settings[0]?.modes||{}
  const progress=days.map(day=>completion(tasks.filter(x=>x.day===day),modes[day])).reduce((a,x)=>({done:a.done+x.done,total:a.total+x.total}),{done:0,total:0})
  const done=progress.done
  const minutes=Math.round(sessions.reduce((s,x)=>s+x.ms,0)/60000)
  const count=counts.reduce((s,x)=>s+x.amount,0)
  const totalCount=data.counts.reduce((s,x)=>s+x.amount,0)
  const recited=data.counts.filter(x=>x.purpose==='recitation').reduce((s,x)=>s+x.amount,0)
  const planned=tasks.filter(x=>!['cancelled','skipped'].includes(x.state)).reduce((s,x)=>s+x.estimate,0)
  const rate=progress.total?done/progress.total:0
  const buckets=days.length>35?[...new Set(days.map(x=>x.slice(0,7)))].slice(-12):days.length>8?Array.from({length:Math.ceil(days.length/7)},(_,i)=>days[i*7]):days
  const barData=buckets.map((key,i)=>{
    const matches=x=>key.length===7?x.day.startsWith(key):days.length>8?x.day>=key&&(!buckets[i+1]||x.day<buckets[i+1]):x.day===key
    return {label:key.slice(5),planned:tasks.filter(x=>matches(x)&&!['cancelled','skipped'].includes(x.state)).reduce((s,x)=>s+x.estimate,0),
      actual:Math.round(sessions.filter(matches).reduce((s,x)=>s+x.ms,0)/60000)}
  })
  const byGroup=(key,rows)=>{
    const totals=new Map()
    for(const row of sessions)totals.set(row[key],(totals.get(row[key])||0)+row.ms)
    return [...totals.entries()].sort((a,b)=>b[1]-a[1]).map(([id,ms])=>({id,name:rows.find(x=>x.id===id)?.name||'未分类',ms}))
  }
  const categories=byGroup('categoryId',data.categories)
  const projects=byGroup('projectId',data.projects)
  const checkins=data.checkins.filter(eligible)
  const marks=checkins.reduce((a,x)=>({...a,[x.day]:(a[x.day]||0)+1}),{})
  const wellness=data.wellness.filter(eligible).sort((a,b)=>a.day.localeCompare(b.day))
  const learning=sessions.filter(x=>data.projects.some(p=>p.id===x.projectId&&p.icon==='study')).reduce((s,x)=>s+x.ms,0)
  const learningAll=data.sessions.filter(x=>data.projects.some(p=>p.id===x.projectId&&p.icon==='study')).reduce((s,x)=>s+x.ms,0)
  return <>
    <PageTitle title="统计" subtitle="回看时间、行动和身心的变化。"/>
    <Segments options={[[ 'day','日'],['week','周'],['month','月'],['year','年'],['custom','自定义']]} value={period} onChange={setPeriod}/>
    {period==='custom'&&<div className="glass panel form-grid"><Input label="开始日期" type="date" value={start} max={end} onChange={e=>setStart(e.target.value)}/>
      <Input label="结束日期" type="date" value={end} min={start} onChange={e=>setEnd(e.target.value)}/></div>}
    <div className="aurora stats-hero"><div><span className="eyebrow">实际专注</span><div className="big-number">{minutes} <small>分钟</small></div><p>计划 {planned} 分钟 · {from} 至 {to}</p></div>
      <Ring rate={rate}><strong>{Math.round(rate*100)}%</strong><span>任务完成率</span></Ring></div>
    <p className="quiet">完成率排除已跳过和已取消任务。低精力日排除未完成的选做任务，休息日仅计入完成项。</p>
    <div className="glass panel metrics small"><span>完成任务<b>{done}/{progress.total}</b></span><span>期间计数<b>{count.toLocaleString()}</b></span><span>累计计数<b>{totalCount.toLocaleString()}</b></span><span>累计念诵<b>{recited.toLocaleString()}</b></span></div>
    <Section title="计划与实际投入" action={<small className="muted"><i className="stat-dot violet-dot"/>计划 <i className="stat-dot mint-dot"/>实际</small>}>
      {planned||minutes?<div className="glass panel"><Bars series={barData}/></div>:<Empty title="暂无足够的时长记录" icon={BarChart3}/>}
    </Section>
    <Section title="时间分布" sub={'学习时长 '+duration(learning/60000)+' · 累计 '+duration(learningAll/60000)}>
      {sessions.length?<div className="glass panel stack">{[[ '分类',categories],['项目',projects]].map(([label,rows])=><div className="stack compact" key={label}><h3>{label}</h3>
        {rows.map(r=><div key={r.id}><div className="chart-caption"><span>{r.name}</span><b>{duration(r.ms/60000)}</b></div><Progress rate={minutes?r.ms/(sessions.reduce((s,x)=>s+x.ms,0)):0}/></div>)}</div>)}</div>
        :<p className="quiet">保存专注记录后，查看时间都用在了哪里。</p>}
    </Section>
    <Section title="习惯热力图" action={<Button kind="soft" onClick={()=>go('habits')}>习惯</Button>}>
      {data.habits.length?<div className="glass panel stack"><Heatmap days={days.slice(-112)} marks={marks} limit={Math.max(1,data.habits.length)}/>
        {data.habits.filter(x=>!x.archived).map(h=>{
          const info=habitStats(h.rule,data.checkins.filter(x=>x.habitId===h.id),h.target,today)
          return <div className="chart-caption" key={h.id}><span>{h.name}</span><b>连续 {info.streak} 天 · 累计 {info.total} 天</b></div>
        })}</div>:<Empty title="还没有可查看的习惯" icon={Sprout}/>}
    </Section>
    <Section title="长期目标进度" action={<Button kind="soft" onClick={()=>go('goals')}>目标</Button>}>
      {data.goals.some(x=>!x.archived)?<div className="glass panel stack">{data.goals.filter(x=>!x.archived).map(x=>{
        const g=goalProgress(x,data)
        return <div key={x.id}><div className="chart-caption"><span>{x.name}</span><b>{Math.round(g.rate*100)}%</b></div><Progress rate={g.rate}/></div>
      })}</div>:<Empty title="还没有长期目标" icon={Target}/>}
    </Section>
    <Section title="身心变化" action={<Button kind="soft" onClick={()=>go('wellness')}>记一笔</Button>}>
      {wellness.length?<div className="glass panel"><div className="chart-caption"><small>睡眠（小时） · 情绪 · 精力</small><small>{wellness.length} 条</small></div>
        <LineChart rows={wellness.slice(-60)} fields={[[ 'sleep','睡眠','#38a8a3',24],['mood','情绪','#887ed4',5],['energy','精力','#c98a56',5]]}/></div>:<Empty title="这个日期范围暂无身心记录" icon={Activity}/>}
    </Section>
  </>
}
