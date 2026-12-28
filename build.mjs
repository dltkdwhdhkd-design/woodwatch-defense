import {readFileSync,readdirSync,mkdirSync,writeFileSync,cpSync} from 'node:fs'
import {extname} from 'node:path'
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.woff2':'font/woff2','.txt':'text/plain','.webp':'image/webp'}
const sources=['public/world.js','public/wire.js','public/economy.js','public/sim.js','roster.js','arena.js','api.js'].map(f=>readFileSync(f,'utf8').replace(/^import .*$/gm,'').replaceAll('export ','')).join('\n')
const files={}
for(let name of readdirSync('public')){
 const ext=extname(name)
 files['/'+name]=[mime[ext],readFileSync('public/'+name,['.woff2','.webp'].includes(ext)?'base64':'utf8')]
}
const worker=sources+'\nconst files='+JSON.stringify(files)+'\n'+`
function decode(data){
 const bin=atob(data),bytes=new Uint8Array(bin.length)
 for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i)
 return bytes
}
export default {
 async fetch(req,env){
   let path=new URL(req.url).pathname
   if(path==='/api')return handle(req,env.DB)
   if(path==='/')path='/index.html'
   const file=files[path]
   if(!file)return new Response('Missing',{status:404})
   const [type,data]=file, binary=type==='font/woff2'||type==='image/webp'
   return new Response(binary?decode(data):data,{headers:{'content-type':type,'cache-control':binary?'public, max-age=86400':'no-cache'}})
 }
}`
mkdirSync('dist/server',{recursive:true})
writeFileSync('dist/server/index.js',worker)
cpSync('drizzle','dist/server/drizzle',{recursive:true})
