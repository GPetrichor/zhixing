import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve,sep,extname} from 'node:path'

const root=resolve('dist')
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'}
let revision=0
createServer(async(req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname
  if(path==='/zhixing-test-version'&&req.method==='POST'){revision++;res.end(String(revision));return}
  if(path==='/zhixing' || path==='/'){res.writeHead(302,{location:'/zhixing/'});res.end();return}
  if(!path.startsWith('/zhixing/')){res.writeHead(404);res.end();return}
  try {
    const requested=decodeURIComponent(path.slice('/zhixing/'.length))||'index.html'
    if(requested.split('/').some(segment=>segment.startsWith('.')))throw new Error('hidden asset not published')
    const file=resolve(root,requested)
    if(!file.startsWith(root+sep))throw new Error('invalid path')
    let bytes=await readFile(file)
    if(path.endsWith('/sw.js')&&revision)bytes=Buffer.from(bytes.toString().replace(/zhixing-assets-[a-f0-9]{16}/,'zhixing-assets-test'+revision))
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'})
    res.end(bytes)
  }catch{res.writeHead(404);res.end()}
}).listen(Number(process.env.ZHIXING_TEST_PORT||4175),'127.0.0.1')
