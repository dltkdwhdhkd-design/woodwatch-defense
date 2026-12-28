import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {database} from './local-db.js'
import {handle} from './api.js'
const db=database()
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.woff2':'font/woff2','.txt':'text/plain','.webp':'image/webp'}
export const server=http.createServer(async(req,res)=>{
 try{
   let url=new URL(req.url,'http://localhost')
   if(url.pathname==='/api'){
     let chunks=[],len=0
     for await(let buf of req){if((len+=buf.length)>4096){res.writeHead(413).end();return}chunks.push(buf)}
     let reply=await handle(new Request(url,{method:req.method,headers:req.headers,body:req.method==='POST'?Buffer.concat(chunks):null}),db)
     res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(await reply.text());return
   }
   let name=url.pathname==='/'?'/index.html':url.pathname
   if(!/^\/[\w.-]+$/.test(name)||!mime[extname(name)])return res.writeHead(404).end()
   let body=await readFile(new URL('./public'+name,import.meta.url))
   res.setHeader('content-type',mime[extname(name)])
   res.end(body)
 }catch(e){if(e.code!=='ENOENT')console.error(e);res.writeHead(e.code==='ENOENT'?404:500).end()}
})
if(import.meta.url==='file://'+process.argv[1])server.listen(Number(process.argv[process.argv.indexOf('--port')+1])||Number(process.env.PORT)||3000,process.argv.includes('--host')?process.argv[process.argv.indexOf('--host')+1]:'0.0.0.0',()=>console.log('Woodwatch · http://localhost:'+server.address().port))
