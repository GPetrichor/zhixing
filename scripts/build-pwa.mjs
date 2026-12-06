import {createHash} from 'node:crypto'
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {join,relative,sep} from 'node:path'

const root='dist'
const bundledLicense=await readFile(join(root,'.vite','license.md'),'utf8')
await writeFile(join(root,'THIRD_PARTY_LICENSES.md'),bundledLicense)
async function filesIn(dir){
  const children=await readdir(dir,{withFileTypes:true})
  const publicEntries=children.filter(entry=>!entry.name.startsWith('.'))
  return (await Promise.all(publicEntries.map(x=>x.isDirectory()?filesIn(join(dir,x.name)):[join(dir,x.name)]))).flat()
}
const files=(await filesIn(root)).filter(p=>!p.endsWith('sw.js')&&!p.endsWith('404.html')).sort()
const hash=createHash('sha256')
const urls=[]
for(const file of files){
  const path=relative(root,file).split(sep).join('/')
  urls.push('./'+path)
  hash.update(path)
  hash.update(await readFile(file))
}
const name='zhixing-assets-'+hash.digest('hex').slice(0,16)
const source=String.raw`
const VERSION = @@VERSION@@;
const FILES = @@FILES@@;
const SCOPE = self.registration.scope;
const HOME = new URL('index.html', SCOPE).href;
const CACHE = VERSION + '::' + SCOPE;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(path => new Request(new URL(path, SCOPE), {cache:'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const existing = await caches.keys();
    await Promise.all(existing.filter(key => key.startsWith('zhixing-assets-') && key.endsWith('::' + SCOPE) && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_ZHIXING') event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (req.mode === 'navigate') return (await cache.match(HOME)) || fetch(req);
    const hit = await cache.match(req, {ignoreSearch:true});
    return hit || fetch(req);
  })());
});
`.replace('@@VERSION@@',JSON.stringify(name)).replace('@@FILES@@',JSON.stringify(urls))
await writeFile(join(root,'sw.js'),source)
await writeFile(join(root,'.nojekyll'),'')
console.log(name+' · '+files.length+' precache resources')
