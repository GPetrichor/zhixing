import {useEffect,useId,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,Check,ChevronLeft,ChevronRight,Image as ImageIcon,Inbox,Plus,X} from 'lucide-react'
import {prepareImage} from '../domain/files.ts'

export function PageTitle({title,subtitle,eyebrow,back,action,children}) {
  return <header className="page-title">
    {back && <button className="icon-btn back" aria-label="返回" onClick={back}><ArrowLeft size={21}/></button>}
    <div className="heading">{eyebrow&&<div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{subtitle&&<p>{subtitle}</p>}</div>
    {action&&<div className="title-action">{action}</div>}{children}
  </header>
}
export function Section({title,sub,action,children}) {
  return <section className="section">{title&&<div className="section-head"><div><h2>{title}</h2>{sub&&<p>{sub}</p>}</div>{action}</div>}{children}</section>
}
export function Empty({title='还没有记录',text,action,icon:Icon=Inbox}) {
  return <div className="empty glass"><span className="empty-icon"><Icon size={23}/></span><strong>{title}</strong>{text&&<p>{text}</p>}{action}</div>
}
export function Button({children,kind='primary',className='',...props}) {
  return <button type="button" className={'btn '+kind+' '+className} {...props}>{children}</button>
}
export function Add({label='新增',onClick}) {
  return <button className="icon-btn accent" aria-label={label} onClick={onClick}><Plus size={23}/></button>
}
export function IconButton({label,icon:Icon,onClick,...props}) {
  return <button type="button" className="icon-btn" aria-label={label} title={label} onClick={onClick} {...props}><Icon size={19}/></button>
}
export function Progress({rate=0,label='完成率'}) {
  return <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(100*Math.max(0,Math.min(1,rate)))}>
    <i style={{width:100*Math.max(0,Math.min(1,rate))+'%'}}/>
  </div>
}
export function Ring({rate=0,children,label='完成率'}) {
  return <div className="ring" style={{'--rate':Math.max(0,Math.min(1,rate))*360+'deg'}} aria-label={label}><div>{children}</div></div>
}
export function Segments({options,value,onChange,label='选项'}) {
  return <div className="segments" aria-label={label}>{options.map(item=>{
    const [key,name]=Array.isArray(item)?item:[item,item]
    return <button type="button" key={key} aria-pressed={value===key} onClick={()=>onChange(key)}>{name}</button>
  })}</div>
}
export function Stepper({label,previous,next,children}) {
  return <div className="stepper">
    <IconButton label={'上一'+label} icon={ChevronLeft} onClick={previous}/>{children}
    <IconButton label={'下一'+label} icon={ChevronRight} onClick={next}/>
  </div>
}
export function Field({label,children,wide=false,hint}) {
  return <label className={'field '+(wide?'wide':'')}><span>{label}</span>{children}{hint&&<small>{hint}</small>}</label>
}
export function Input({label,wide,hint,...props}) {return <Field label={label} wide={wide} hint={hint}><input aria-label={label} {...props}/></Field>}
export function TextArea({label,wide=true,...props}) {return <Field label={label} wide={wide}><textarea aria-label={label} rows={3} {...props}/></Field>}
export function Select({label,items,wide,...props}) {
  return <Field label={label} wide={wide}><select aria-label={label} {...props}>{items.map(item=>{
    const [key,name]=Array.isArray(item)?item:[item,item]
    return <option key={key} value={key}>{name}</option>
  })}</select></Field>
}
export function CheckField({children,...props}) {return <label className="check-field"><input type="checkbox" {...props}/>{children}</label>}
export function ToggleCheck({label,done,onClick}) {
  return <button className={'check-btn '+(done?'checked':'')} aria-label={label} aria-pressed={done} onClick={onClick}>{done&&<Check size={17}/>}</button>
}
export function LinkRow({title,sub,icon:Icon,onClick,right,tone='blue'}) {
  return <button type="button" className="link-row" onClick={onClick}>
    {Icon&&<span className={'row-icon '+tone}><Icon size={19}/></span>}<span className="link-text"><strong>{title}</strong>{sub&&<small>{sub}</small>}</span>
    {right}<ArrowRight className="row-arrow" size={16}/>
  </button>
}
export function Avatar({name='',tone=0}) {
  return <span aria-hidden="true" className={'avatar tone-'+Math.abs(tone%4)}>{Array.from(name.trim())[0]||'·'}</span>
}
export function Sheet({title,close,children,className=''}) {
  const ref=useRef(null)
  const titleId=useId()
  const prevFocus=useRef(document.activeElement)
  useEffect(()=>{
    const previousOverflow=document.body.style.overflow
    document.body.style.overflow='hidden'
    const dialog=ref.current
    dialog?.showModal()
    return ()=>{dialog?.close();document.body.style.overflow=previousOverflow;prevFocus.current?.focus?.()}
  },[])
  return <dialog ref={ref} className={'sheet '+className} aria-labelledby={titleId} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget) close()}}>
    <div className="sheet-body"><div className="handle"/><header className="sheet-title"><h2 id={titleId}>{title}</h2><IconButton label="关闭" icon={X} onClick={close}/></header>{children}</div>
  </dialog>
}
export function Form({submit,children,label='保存记录',className=''}) {
  const [pending,setPending]=useState(false)
  const [error,setError]=useState('')
  const busy=useRef(false)
  return <form className={className} onSubmit={async e=>{
    e.preventDefault()
    if(busy.current)return
    busy.current=true
    setPending(true);setError('')
    const data=new FormData(e.currentTarget)
    try {await submit(data)} catch(err){setError(err?.message||'保存失败')}
    finally {setPending(false);busy.current=false}
  }}>{children}{error&&<p className="form-error" role="alert">{error}</p>}<Button type="submit" className="form-submit" disabled={pending}>{pending?'处理中…':label}</Button></form>
}
export const values = (form) => Object.fromEntries(form.entries())
export const fx = (rows=[]) => [['','无'],...rows.map(x=>[x.id,x.name])]
export function ImageInput({onChange}) {
  const [names,setNames]=useState([])
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(false)
  return <div className="image-input"><label>
    <span className="row-icon mint"><ImageIcon size={19}/></span><span><strong>选择凭证图片</strong><small>保存在本机，可多选 · 单张不超过 24 MB</small></span>
    <input type="file" accept="image/*" multiple onChange={async e=>{
      const files=Array.from(e.target.files||[])
      setLoading(true);setError('')
      try {
        const images=await Promise.all(files.map(prepareImage))
        onChange(images);setNames(images.map(x=>x.name+' · '+Math.ceil(x.file.size/1024)+' KB'))
      } catch(err){setError(err.message);onChange([]);setNames([])}
      finally {setLoading(false)}
    }}/>
  </label>{loading&&<small>正在处理图片</small>}{names.map((n,i)=><small key={i}>{n}</small>)}{error&&<p className="form-error">{error}</p>}</div>
}
function LocalImage({file,alt,...props}) {
  const [url,setUrl]=useState('')
  useEffect(()=>{const src=URL.createObjectURL(file);setUrl(src);return ()=>URL.revokeObjectURL(src)},[file])
  return url?<img src={url} alt={alt} {...props}/>:null
}
export function Gallery({items,onDelete}) {
  const [view,setView]=useState(null)
  if(!items.length)return null
  return <><div className="gallery">{items.map(row=><figure key={row.id}><button type="button" onClick={()=>setView(row)} aria-label={'放大 '+row.name}><LocalImage file={row.file} alt={row.name}/></button>
    <figcaption>{Math.ceil(row.file.size/1024)} KB {onDelete&&<button type="button" className="text-btn danger" onClick={()=>onDelete(row)}>删除</button>}</figcaption></figure>)}</div>
    {view&&<Sheet title={view.name} close={()=>setView(null)}><LocalImage file={view.file} alt={view.name} className="zoom-img"/></Sheet>}</>
}
export function DragHandle({label,id,onReorder}) {
  const [dragging,setDragging]=useState(false)
  return <button type="button" className={'drag-handle '+(dragging?'dragging':'')} aria-label={'拖动排序 '+label}
    onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);setDragging(true)}}
    onPointerCancel={()=>setDragging(false)}
    onPointerUp={e=>{
      setDragging(false)
      const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-sort-id]')?.dataset.sortId
      if(target&&target!==id)onReorder(id,target)
    }}>⠿</button>
}
