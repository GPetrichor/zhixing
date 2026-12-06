import {readFile,readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {transformWithOxc} from 'vite'

async function list(dir) {
  const entries=await readdir(dir,{withFileTypes:true})
  return (await Promise.all(entries.map(x=>x.isDirectory()?list(join(dir,x.name)):join(dir,x.name)))).flat()
}
let failures=0
for(const file of await list('src')){
  const source=await readFile(file,'utf8')
  if(!/\.(?:ts|jsx|css)$/.test(file))continue
  if(/\b(?:fetch\(\s*['"]https?:|url\(\s*['"]?https?:|dangerouslySetInnerHTML|eval\()/.test(source)){
    console.error(file+': forbidden dynamic markup or remote frontend resource')
    failures++
  }
  for(const [i,line] of source.split(/\r?\n/).entries()) {
    if(/\s+$/.test(line)){console.error(file+':'+(i+1)+' trailing whitespace');failures++}
  }
  if(/\.(?:ts|jsx)$/.test(file)){
    try {await transformWithOxc(source,file,{jsx:{runtime:'automatic'}})}
    catch(error){console.error(file+': '+error.message);failures++}
  }
}
if(failures)process.exitCode=1
else console.log('Source syntax, formatting and local-resource checks passed')
