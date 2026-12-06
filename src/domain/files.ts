export function csv(headers:string[], rows:(string|number|null|undefined)[][]) {
  const field=(value:string|number|null|undefined)=>{
    let text=String(value??'')
    if (typeof value==='string' && /^[\s\uFEFF\u200B]*[=+@-]|^[\t\r\n]/.test(text)) text="'"+text
    return '"'+text.replaceAll('"','""')+'"'
  }
  return '\uFEFF'+[headers,...rows].map(row=>row.map(field).join(',')).join('\r\n')
}
export function download(name:string,text:string,mime='text/csv;charset=utf-8') {
  const anchor=document.createElement('a')
  const url=URL.createObjectURL(new Blob([text],{type:mime}))
  anchor.href=url
  anchor.download=name
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
export async function prepareImage(file:File) {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件')
  if (file.size>24*1024*1024) throw new Error('单张图片请小于 24 MB')
  if (file.size<1300000 || !['image/jpeg','image/png','image/webp'].includes(file.type)) return {name:file.name,file}
  const bitmap=await createImageBitmap(file).catch(()=>null)
  if (!bitmap) return {name:file.name,file}
  try {
    const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height))
    const canvas=document.createElement('canvas')
    canvas.width=Math.round(bitmap.width*scale)
    canvas.height=Math.round(bitmap.height*scale)
    const ctx=canvas.getContext('2d')
    if (!ctx || Math.min(canvas.width,canvas.height)<640) return {name:file.name,file}
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
    const smaller=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',0.92))
    return smaller && smaller.size<file.size ? {name:file.name.replace(/\.[^.]+$/,'.jpg'),file:smaller} : {name:file.name,file}
  } finally {
    bitmap.close()
  }
}

