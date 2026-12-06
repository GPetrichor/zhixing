import {test,expect} from '@playwright/test'
import {mkdir} from 'node:fs/promises'

const press=(page,name)=>page.getByRole('button',{name,exact:true}).first().click()
const open=async(page,section,title)=>{
  await page.goto('./#/'+section)
  await expect(page.getByRole('heading',{name:title,exact:true}).first()).toBeVisible()
}
async function seeded(page){
  await page.evaluate(async()=>{
    const connection=await new Promise((resolve,reject)=>{
      const request=indexedDB.open('zhixing-local')
      request.onerror=reject
      request.onsuccess=()=>resolve(request.result)
    })
    const now=Date.now()
    const day=new Date(now-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
    const month=day.slice(0,7)
    const first=month+'-01'
    const row=(id,data)=>({id,createdAt:now,updatedAt:now,...data})
    const recurring={start:first,kind:'daily'}
    const categories=[row('study',{name:'学习',color:'#77a7da'}),row('practice',{name:'练习',color:'#74bfb0'})]
    const task=(id,name,start,categoryId,kind,state,estimate)=>row(id,{name,day,start,end:'',estimate,state,categoryId,kind,projectId:'',goalId:'',priority:'normal',target:kind==='count'?108:1,
      auto:true,optional:false,order:0,notes:'',subtasks:[]})
    const memberNames=['示例甲','示例乙','示例丙','示例丁','示例戊','示例己','示例庚','示例辛']
    const firstMonth=month.slice(0,4)+'-01'
    const members=memberNames.map((name,i)=>row('m'+i,{name,note:'',defaultAmount:null,periods:[{start:firstMonth}],order:i,deleted:false}))
    const recordedMonths=Array.from({length:Number(month.slice(5))},(_,i)=>month.slice(0,4)+'-'+String(i+1).padStart(2,'0'))
    const fees=recordedMonths.flatMap((mth,j)=>members.map((m,i)=>row(mth+'@'+m.id,{month:mth,memberId:m.id,name:m.name,memberNote:'',order:i,
      status:mth===month?['paid','partial','unpaid','exempt','paid','paid','unpaid','unpaid'][i]:['paid','paid','partial','paid','unpaid','paid','exempt'][(i+j)%7],due:null,amount:i===0?10000:null,day:'',note:''})))
    const rows={
      settings:[row('preferences',{theme:'light',pomo:25,breakMinutes:5})],
      tasks:[task('t1','英语听力练习','08:30','study','timer','done',45),task('t2','阅读并整理学习笔记','10:00','study','check','doing',40),task('t3','今日练习计数','15:30','practice','count','todo',30),task('t4','整理下周学习材料','','study','check','todo',20)],
      categories,
      goals:[row('g1',{name:'英语阅读积累',categoryId:'study',start:first,end:'',target:10,unit:'小时',method:'time',notes:'读完并整理本月的学习材料。',complete:false,archived:false}),
        row('g2',{name:'练习累计 1 万次',categoryId:'practice',start:first,end:'',target:10000,unit:'次',method:'count',notes:'',complete:false,archived:false})],
      sessions:[row('s1',{startedAt:now-3000000,day,taskId:'t1',projectId:'',categoryId:'study',goalId:'g1',mode:'pomo',notes:'',ms:2700000})],
      counters:[row('c1',{name:'练习计数',step:108,target:500,goalId:'g2'})],
      counts:[row('ct1',{counterId:'c1',taskId:'',goalId:'g2',projectId:'',day,amount:216,notes:''})],
      drafts:[row('counter:c1',{counterId:'c1',taskId:'',goalId:'g2',start:now,day,total:108,changes:[108]})],
      habits:[row('h1',{name:'每日阅读',rule:recurring,unit:'次',target:1,archived:false})],
      checkins:[row('h1@'+day,{habitId:'h1',day,amount:1})],
      wellness:[row(day,{day,sleep:7.5,bedtime:'23:00',wake:'06:30',mood:4,energy:4,body:'',notes:''})],
      loans:[row('l1',{name:'示例借款甲',direction:'out',amount:360000,day:first,due:'',notes:'示例凭证与还款记录'}),row('l2',{name:'示例借款乙',direction:'out',amount:500000,day:first,due:'',notes:''}),
        row('l3',{name:'示例借款丙',direction:'out',amount:200000,day:first,due:'',notes:''})],
      repayments:[row('r1',{loanId:'l1',day:first,amount:100000,notes:'首次归还'}),row('r2',{loanId:'l1',day,amount:100000,notes:''}),
        row('r3',{loanId:'l3',day,amount:200000,notes:''})],
      members,months:recordedMonths.map(mth=>row(mth,{month:mth,generatedOn:day})),fees,
    }
    const tx=connection.transaction(Object.keys(rows),'readwrite')
    const finished=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject;tx.onabort=reject})
    for(const [name,records] of Object.entries(rows))for(const record of records)tx.objectStore(name).put(record)
    await finished
    connection.close()
  })
}
async function capture(page,name,width){
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  await page.screenshot({path:'screenshots/'+width+'/'+name+'.png',animations:'disabled'})
}
test('记录全部移动端交付页面，验证 390、430 和 320 宽度',async ({browser})=>{
  test.setTimeout(160000)
  for(const [width,height] of [[390,844],[430,932],[320,640]]){
    await mkdir('screenshots/'+width,{recursive:true})
    const context=await browser.newContext({baseURL:test.info().project.use.baseURL,viewport:{width,height},isMobile:true,hasTouch:true,locale:'zh-CN',reducedMotion:'reduce'})
    const page=await context.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await open(page,'today','今日')
    await capture(page,'00-empty',width)
    await seeded(page)
    await page.reload()
    await expect(page.getByText('阅读并整理学习笔记',{exact:true}).first()).toBeVisible()
    await capture(page,'01-today',width)
    await press(page,'新增任务')
    await expect(page.getByRole('dialog')).toBeVisible()
    await capture(page,'06-task-editor',width)
    if(width===390){
      await page.setViewportSize({width,height:470})
      await page.getByLabel('任务名称',{exact:true}).focus()
      await expect(page.getByLabel('任务名称',{exact:true})).toBeInViewport()
      await capture(page,'18-short-viewport-editor',width)
      await page.setViewportSize({width,height})
    }
    for(const [name,route,title] of [
      ['02-plan','plan','计划'],['03-focus','focus','专注'],['04-stats','stats','统计'],['05-mine','mine','我的'],['07-goals','goals','长期目标'],
      ['08-counter','counter','计数器'],['09-loans','loans','借款账本'],['11-loan-detail','loan?id=l1','借款详情'],['12-fees','fees','月度会费'],
      ['13-members','members','成员管理'],['14-annual','annual','年度总览'],['15-backup','backup','数据备份与恢复']]){
      await open(page,route,title)
      await capture(page,name,width)
      if(name==='09-loans'){
        await press(page,'新增借款')
        await capture(page,'10-loan-editor',width)
      }
      if(name==='11-loan-detail'){
        await press(page,'部分归还')
        await capture(page,'16-repayment-editor',width)
      }
      if(name==='12-fees'){
        await press(page,'查看 示例甲 缴费详情')
        await capture(page,'17-fee-editor',width)
      }
      if(name==='14-annual'){
        const pinned=page.locator('.matrix tbody th').first()
        const start=(await pinned.boundingBox()).x
        await page.locator('.matrix-wrap').evaluate(el=>{el.scrollLeft=el.scrollWidth})
        await expect.poll(async()=>Math.round((await pinned.boundingBox()).x)).toBe(Math.round(start))
      }
    }
    if(width===390){
      await open(page,'appearance','主题与外观')
      await press(page,'深色')
      await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
      await open(page,'today','今日')
      await capture(page,'19-dark-today',width)
    }
    expect(errors).toEqual([])
    await context.close()
  }
})
