import {useEffect,useState} from 'react'
import {Activity,Archive,BookOpen,CalendarDays,CircleDollarSign,Database,Download,FolderOpen,HardDrive,Layers3,NotebookPen,Palette,Settings2,ShieldCheck,Sprout,Target,Trash2,Upload,UserRound} from 'lucide-react'
import {useApp} from './app-state.jsx'
import {Add,Avatar,Button,CheckField,Empty,Form,Input,LinkRow,PageTitle,Section,Select,TextArea,values} from './common.jsx'
import {db,patchSetting,remove,write} from '../data/db.ts'
import {deleteCountEntries} from '../data/activity.ts'
import {activityCsv} from '../domain/reports.ts'
import {download} from '../domain/files.ts'
import {dateKey} from '../domain/dates.ts'
import {orphanImages} from '../data/finance.ts'
import {deleteLoan} from '../data/finance.ts'

const labels={tasks:'任务记录',series:'重复规则',templates:'日程模板',categories:'分类',projects:'项目',goals:'长期目标',goalEntries:'目标进度',sessions:'专注记录',timer:'正在计时',counters:'计数器',drafts:'计数会话',counts:'计数记录',habits:'习惯',checkins:'习惯打卡',journals:'日记与复盘',wellness:'身心记录',loans:'借款',repayments:'还款',members:'成员',months:'会费月份',fees:'会费记录',attachments:'图片凭证',settings:'应用设置',matrix:'本年度会费矩阵'}
export function Mine(){
  const {data,go,pwa}=useApp()
  const name=data.settings[0]?.name||'我的空间'
  return <>
    <PageTitle title="我的" subtitle="把日常整理成自己的节奏。"/>
    <div className="aurora profile-hero"><Avatar name={name} tone={1}/><div><h2>{name}</h2><p>{pwa.ready?'离线资源已就绪':pwa.enabled?'等待离线缓存':'本地数据空间'}</p></div>
      <Button kind="soft" onClick={()=>go('profile')}>编辑资料</Button></div>
    <Section title="日常管理"><div className="glass list">
      {[[Layers3,'分类与项目','categories','组织类别、学习和修行项目'],[Target,'目标管理','goals','追踪长期进度'],[Sprout,'习惯管理','habits','日常打卡和补录'],
      [CalendarDays,'日程模板','templates','管理常用日程'],[NotebookPen,'日记与复盘','journal','回顾当天并记录收获'],[Activity,'身心记录','wellness','睡眠、情绪与精力']].map(([icon,title,id,sub],i)=><LinkRow key={id} icon={icon} tone={['blue','violet','mint','blue','peach','mint'][i]} title={title} sub={sub} onClick={()=>go(id)}/>)}</div></Section>
    <Section title="账务"><div className="glass list"><LinkRow title="账务管理" sub="借款账本 · 月度会费 · 年度总览" icon={CircleDollarSign} tone="mint" onClick={()=>go('billing')}/></div></Section>
    <Section title="应用与数据"><div className="glass list">
      {[[Palette,'主题与外观','appearance'],[Database,'数据备份与恢复','backup'],[Download,'数据导出','export'],[Trash2,'数据清理','cleanup'],[Settings2,'应用设置','settings']].map(([icon,title,id],i)=><LinkRow key={id} title={title} icon={icon} tone={['violet','mint','blue','peach','blue'][i]} onClick={()=>go(id)}/>)}</div></Section>
  </>
}
export function Profile(){
  const {data,back,toast}=useApp()
  return <><PageTitle title="个人资料" back={back}/><div className="glass panel">
    <Form submit={async f=>{await patchSetting({name:String(f.get('name')).trim()});toast('资料已保存')}}>
      <Input label="称呼" name="name" maxLength={30} defaultValue={data.settings[0]?.name||''} placeholder="用于今日问候"/>
    </Form></div></>
}
export function Appearance(){
  const {data,back,run}=useApp()
  const theme=data.settings[0]?.theme||'light'
  return <><PageTitle title="主题与外观" back={back}/><div className="aurora panel"><h2>极光主题</h2><p>冰川蓝、雾霭紫与薄荷青。</p></div>
    <div className="glass list">{[[ 'light','浅色'],['dark','深色'],['system','跟随系统']].map(([id,name])=><LinkRow key={id} title={name} icon={Palette} right={id===theme?<span className="status-pill mint">当前</span>:null} onClick={()=>run(()=>patchSetting({theme:id}))}/>)}</div></>
}
export function Settings(){
  const {data,back,toast,pwa,confirm,go}=useApp()
  return <><PageTitle title="应用设置" back={back}/>
    <div className="glass panel stack"><div className="inline"><ShieldCheck size={20}/><h3>离线状态</h3></div>
      <p>{pwa.ready?'离线资源已就绪，可以在飞行模式下使用核心功能。':pwa.error?'应用资源缓存未完成。请在有网络时重新打开。':pwa.enabled?'正在准备离线资源，请保持页面打开。':'离线缓存需通过 HTTPS 或本机生产预览启用。'}</p>
      {pwa.waiting&&<Button kind="soft" disabled={Boolean(data.timer.length||data.drafts.some(x=>x.total))} onClick={()=>confirm('应用更新','页面将重新加载。请先保存正在编辑的内容。',pwa.apply)}>应用缓存更新</Button>}
      {!pwa.waiting&&<small className="muted">版本 {__APP_VERSION__}</small>}
      <Button kind="soft" onClick={async()=>{
        const persisted=await navigator.storage?.persist?.().catch(()=>false)
        toast(persisted?'浏览器已授予持久存储':'当前浏览器未授予持久存储')
      }}>请求持久化存储</Button></div>
    <div className="glass panel"><Form submit={async f=>{const r=values(f);await patchSetting({pomo:Number(r.pomo),breakMinutes:Number(r.rest)});toast('默认时长已保存')}}>
      <div className="form-grid"><Input label="默认番茄钟（分钟）" name="pomo" type="number" min="1" max="1440" required defaultValue={data.settings[0]?.pomo||25}/>
      <Input label="默认休息（分钟）" name="rest" type="number" min="1" max="1440" required defaultValue={data.settings[0]?.breakMinutes||5}/></div>
    </Form></div>
    <div className="glass panel stack"><strong>安装到 iPhone 主屏幕</strong><p>用 Safari 打开 HTTPS 地址，点分享，选择「添加到主屏幕」。打开主屏幕图标后，在有网络时等待离线资源就绪。</p>
      <Button kind="soft" onClick={()=>go('backup')}>备份设备数据</Button></div>
  </>
}
function JournalForm({day,entry}){
  const {close,today,toast}=useApp()
  return <Form submit={async f=>{const r=values(f);await write('journals',r,r.day);close();toast('复盘已保存')}}>
    <Input label="复盘日期" type="date" name="day" defaultValue={entry?.day||day||today} readOnly={!!entry} required/>
    {[[ 'done','今日完成事项'],['gains','今日收获'],['pending','未完成事项'],['feelings','情绪及身体感受'],['tomorrow','明日计划'],['text','自由日记']].map(([key,label])=><TextArea key={key} name={key} label={label} defaultValue={entry?.[key]}/>)}
  </Form>
}
function WellnessForm({entry,day}){
  const {close,today,toast}=useApp()
  return <Form submit={async f=>{
    const r=values(f);await write('wellness',{...r,sleep:Number(r.sleep||0),mood:Number(r.mood),energy:Number(r.energy)},r.day);close();toast('身心记录已保存')
  }}><div className="form-grid">
    <Input label="日期" type="date" name="day" defaultValue={entry?.day||day||today} readOnly={!!entry} required wide/>
    <Input label="入睡时间" type="time" name="bedtime" defaultValue={entry?.bedtime}/>
    <Input label="起床时间" type="time" name="wake" defaultValue={entry?.wake}/>
    <Input label="睡眠时长（小时）" name="sleep" type="number" min="0" max="24" step="0.1" defaultValue={entry?.sleep}/>
    <Select label="情绪评分" name="mood" items={[[0,'未记录'],1,2,3,4,5]} defaultValue={entry?.mood||0}/>
    <Select label="精力评分" name="energy" items={[[0,'未记录'],1,2,3,4,5]} defaultValue={entry?.energy||0}/>
    <TextArea label="身体状态" name="body" defaultValue={entry?.body}/>
    <TextArea label="自定义备注" name="notes" defaultValue={entry?.notes}/>
  </div></Form>
}
export function Journal({day:initial,wellness=false}){
  const {data,open,back,confirmDelete,today}=useApp()
  const [day,setDay]=useState(initial||today)
  const [filter,setFilter]=useState('')
  const store=wellness?'wellness':'journals'
  const Editor=wellness?WellnessForm:JournalForm
  const title=wellness?'身心记录':'日记与复盘'
  const list=data[store].filter(x=>!filter||x.day.startsWith(filter)).sort((a,b)=>b.day.localeCompare(a.day))
  const show=entry=>open(entry?'编辑 '+title:'新增 '+title,<><Editor day={day} entry={entry}/>
    {entry&&<Button kind="danger" onClick={()=>confirmDelete('删除这条记录','这项操作会永久删除当天的这条记录。',()=>remove(store,entry.id))}>删除记录</Button>}</>)
  return <><PageTitle title={title} subtitle={wellness?'为自己留下睡眠、情绪和精力的观察。':'今天的收获、感受与明天的安排。'} back={back} action={<Add label={'新增'+title} onClick={()=>show(data[store].find(x=>x.day===day))}/>}/>
    <div className="aurora panel stack"><Input label="选择记录日期" type="date" value={day} onChange={e=>setDay(e.target.value)}/>
      <Button onClick={()=>show(data[store].find(x=>x.day===day))}>{data[store].some(x=>x.day===day)?'编辑当日记录':'填写当日记录'}</Button></div>
    <Section title="历史记录" action={<input type="month" aria-label="筛选记录月份" value={filter} onChange={e=>setFilter(e.target.value)}/>}>
      {list.length?<div className="glass list">{list.map(x=><LinkRow key={x.id} title={x.day} sub={wellness?('睡眠 '+x.sleep+' 小时 · 情绪 '+(x.mood||'—')+' · 精力 '+(x.energy||'—')):(x.gains||x.text||x.done||'日常记录').slice(0,54)} onClick={()=>show(x)}/>)}</div>:<Empty title="没有对应的历史记录" icon={NotebookPen}/>}
    </Section></>
}
function CategoryForm({row}){
  const {close}=useApp()
  return <Form submit={async f=>{const r=values(f);await write('categories',{name:r.name.trim(),color:r.color},row?.id);close()}}>
    <div className="form-grid"><Input label="分类名称" name="name" required defaultValue={row?.name}/><Input label="分类颜色" name="color" type="color" defaultValue={row?.color||'#65bcb4'}/></div>
  </Form>
}
export function Categories(){
  const {data,go,open,back,confirmDelete}=useApp()
  return <><PageTitle title="分类与项目" back={back} action={<Add label="新增分类" onClick={()=>open('新增分类',<CategoryForm/>)}/>}/>
    <div className="glass list"><LinkRow title="学习与修行项目" icon={Layers3} onClick={()=>go('projects')}/></div>
    <Section title="分类列表">{data.categories.length?<div className="glass list">{data.categories.map(x=><LinkRow key={x.id} title={x.name} right={<span className="category-dot" style={{background:x.color}}/>}
      onClick={()=>open('编辑分类',<><CategoryForm row={x}/><Button kind="danger" onClick={()=>confirmDelete('删除分类','关联任务、专注和目标仍然保留，显示为未分类。',()=>remove('categories',x.id))}>删除分类</Button></>)}/>)}</div>
      :<Empty title="还没有分类" icon={FolderOpen}/>}</Section></>
}

async function saveBackup(){
  const {exportBackup}=await import('../data/backup.ts')
  const text=await exportBackup()
  download('Zhixing-'+dateKey()+'.backup.json',text,'application/json')
  await patchSetting({backupAt:Date.now()})
}
export function Backup(){
  const {data,back,run,confirm,toast,pwa}=useApp()
  const [incoming,setIncoming]=useState(null)
  const [preview,setPreview]=useState([])
  const [name,setName]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [policy,setPolicy]=useState('local')
  const backupAt=data.settings[0]?.backupAt
  async function importFile(e){
    const file=e.target.files?.[0]
    if(!file)return
    setBusy(true);setIncoming(null);setError('');setName(file.name)
    try {
      const {parseBackup,backupPreview}=await import('../data/backup.ts')
      const parsed=parseBackup(await file.text())
      setIncoming(parsed);setPreview(backupPreview(parsed,data))
    }
    catch(err){setError(err.message)}
    finally{setBusy(false);e.target.value=''}
  }
  const finish=async(mode)=>{
    const {restoreBackup}=await import('../data/backup.ts')
    await restoreBackup(incoming,mode,policy)
    setIncoming(null);setName('');toast('恢复完成')
  }
  return <>
    <PageTitle title="数据备份与恢复" back={back} subtitle="迁移设备或升级前，先带走一份完整的数据。"/>
    <div className="aurora backup-hero"><span className="row-icon mint"><Database size={23}/></span><h2>完整备份</h2><p>包含所有业务记录、设置、进行中的会话及本地图片。</p>
      <Button onClick={()=>confirm('导出完整备份','文件含姓名、账务、日记和图片等隐私资料。请妥善保管。',saveBackup,{danger:false})}><Download size={18}/>导出备份文件</Button>
      <small>{backupAt?'上次导出 '+new Date(backupAt).toLocaleDateString('zh-CN'):'建议定期手动备份'}</small></div>
    <Section title="从备份恢复"><div className="glass panel stack">
      <label className="upload"><Upload size={22}/><strong>选择备份 JSON</strong><input aria-label="选择备份 JSON" type="file" accept=".json,application/json" onChange={importFile}/></label>
      {busy&&<p>正在验证备份…</p>}{error&&<p className="form-error" role="alert">{error}</p>}
      {incoming&&<><h3>{name}</h3><p className="muted">校验通过。发现 {preview.reduce((s,x)=>s+x.total,0)} 条记录、{preview.reduce((s,x)=>s+x.overlaps,0)} 条重复。</p>
        {preview.length>0&&<div className="restore-preview">{preview.map(x=><div className="static-row" key={x.name}>{labels[x.name]}<b>{x.total} 条 · 重复 {x.overlaps}</b></div>)}</div>}
        <Select label="合并冲突处理" items={[[ 'local','优先保留本机记录'],['newest','同一 ID 采用较新记录']]} value={policy} onChange={e=>setPolicy(e.target.value)}/>
        <div className="button-grid"><Button onClick={()=>run(()=>finish('merge'))}>合并恢复</Button>
          <Button kind="danger" onClick={()=>confirm('覆盖恢复','将先下载当前数据备份，再替换本机全部数据。请确认你选择了正确的文件。',()=>confirm('再次确认覆盖','此操作会替换全部现有业务数据及图片。',async()=>{await saveBackup();await finish('replace')}))}>覆盖恢复</Button></div></>}
    </div></Section>
    <p className="quiet">设备存储可能被系统清理。请将备份保存在安全位置。应用未为本地数据库增加独立加密。</p>
  </>
}
const exports=['tasks','sessions','counts','checkins','loans','fees','matrix']
export function Exports(){
  const {data,back}=useApp()
  return <><PageTitle title="数据导出" subtitle="CSV 使用 UTF-8 编码，适合用 Excel 打开。" back={back}/>
    <div className="glass list">{exports.map(x=><LinkRow key={x} title={labels[x]} icon={Download} onClick={()=>download(dateKey()+'-'+labels[x]+'.csv',activityCsv(x,data))}/>)}</div>
    <p className="quiet">导出的文件可能包含个人信息，请自行妥善保管。</p></>
}
const deletable=['tasks','categories','sessions','counts','checkins','journals','wellness','loans','repayments','attachments']
export function Cleanup(){
  const {data,back,confirm,run,toast}=useApp()
  const [scope,setScope]=useState('tasks')
  const [checked,setChecked]=useState([])
  const [storage,setStorage]=useState(null)
  const [search,setSearch]=useState('')
  useEffect(()=>{
    Promise.all([orphanImages(),navigator.storage?.estimate?.().catch(()=>null)]).then(([images,estimate])=>setStorage({...images,...estimate})).catch(()=>{})
  },[data.attachments,data.loans,data.repayments,data.fees])
  const visible=data[scope].filter(x=>(scope!=='tasks'||!x.deleted)&&String(x.name||x.day||x.id).includes(search.trim()))
  async function deleteRecords(ids){
    if(scope==='loans'){for(const id of ids)await deleteLoan(id)}
    else if(scope==='tasks')await db.data('tasks').bulkUpdate(ids.map(key=>({key,changes:{deleted:true,updatedAt:Date.now()}})))
    else if(scope==='counts')await deleteCountEntries(ids)
    else await db.data(scope).bulkDelete(ids)
    setChecked([]);toast('已处理 '+ids.length+' 条记录')
  }
  return <>
    <PageTitle title="数据清理" back={back}/>
    <div className="aurora panel stack"><div className="inline"><HardDrive size={21}/><h3>本地存储</h3></div>
      <p>图片占用 {Math.round((storage?.total||0)/1024)} KB{storage?.usage?' · 浏览器估计本站使用 '+Math.round(storage.usage/1024)+' KB':''}</p>
      <Button kind="soft" disabled={!storage?.ids.length} onClick={()=>confirm('清理无关联图片','将再次检查图片关联，并删除 '+storage.ids.length+' 张无关联凭证。',()=>confirm('再次确认清理','这些图片无法通过应用恢复。',async()=>{const clean=await orphanImages(true);toast('已清理 '+clean.ids.length+' 张图片')}))}>清理无关联图片 {storage?.ids.length||0}</Button>
    </div>
    <Section title="按类选择记录"><div className="glass panel stack">
      <Select label="记录分类" items={deletable.map(x=>[x,labels[x]])} value={scope} onChange={e=>{setScope(e.target.value);setChecked([]);setSearch('')}}/>
      <Input label="筛选记录" value={search} onChange={e=>setSearch(e.target.value)}/>
      <div className="cleanup-list">{visible.map(x=><CheckField key={x.id} checked={checked.includes(x.id)} onChange={()=>setChecked(old=>old.includes(x.id)?old.filter(y=>y!==x.id):[...old,x.id])}>{x.name||x.day||x.id}</CheckField>)}</div>
      {visible.length>0&&<Button kind="soft" onClick={()=>setChecked(checked.length===visible.length?[]:visible.map(x=>x.id))}>{checked.length===visible.length?'取消全选':'全选筛选结果'}</Button>}
      <Button kind="danger" disabled={!checked.length} onClick={()=>confirm('删除选定记录','选中的 '+checked.length+' 条'+labels[scope]+'将删除。',()=>confirm('再次确认删除','请确认选定范围。',()=>deleteRecords(checked)))}>删除选定记录 ({checked.length})</Button>
    </div></Section>
    <Button kind="danger" onClick={()=>confirm('清空全部本地数据','任务、账务、凭证与设置将全部删除。',()=>confirm('再次确认清空','请确认你已另存备份。',async()=>{const {clearAll}=await import('../data/backup.ts');await clearAll();toast('本地数据已清空')}))}>清空全部数据</Button>
  </>
}
