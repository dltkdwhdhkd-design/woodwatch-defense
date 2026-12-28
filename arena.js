import {holdsSeat} from './roster.js'
import {deal,marketCard,newBank,paired,requestsFor} from './public/economy.js'
const arenaKey=(code,i)=>code+':'+String(i).padStart(2,'0')
export async function arenaRequest(db,code,data,now){
 const {team,order,token}=data
 for(let attempt=0;attempt<4;attempt++){
   const {results}=await db.prepare('SELECT data FROM rooms WHERE code BETWEEN ? AND ? ORDER BY code')
     .bind(arenaKey(code,1),arenaKey(code,12)).all()
   const teams=results.map(r=>JSON.parse(r.data))
   const m=teams.find(g=>g.team===team&&g.players.some(p=>p.token===token&&holdsSeat(g,p,now)))
   if(!m)return {error:'조 배정을 확인한 뒤 다시 열어 주세요.'}
   const snapshot=()=>({teams:teams.map(marketCard),requests:requestsFor(teams,team,now),gold:m.bank?.gold??10,stock:m.stock,sent:m.bank?.sent||0})
   if(!order)return snapshot()
   const other=paired(order.kind)?teams.find(g=>g.team===order.to):null
   const pair=other&&other!==m?[m,other]:[m]
   const before=pair.map(g=>({k:arenaKey(code,g.team),stock:[...g.stock],bank:g.bank?structuredClone(g.bank):null,day:g.day,round:g.round||0}))
   for(const g of pair)g.bank??=newBank()
   const error=deal(m,other,order,now)
   if(error)return {...snapshot(),error}
   const edits=before.map((v,i)=>({...v,nextStock:pair[i].stock,nextBank:pair[i].bank}))
   // Check just the economy, membership and current round, never stale positions.
   // Both sides of a sale or raid commit in the very same SQLite statement.
   const updated=await db.prepare(`WITH
     edits AS MATERIALIZED (SELECT json_extract(value,'$.k') AS k,value AS spec FROM json_each(?)),
     matches AS MATERIALIZED (SELECT code FROM rooms JOIN edits ON k=code
       WHERE json_extract(data,'$.phase') IN ('day','night')
       AND json_extract(data,'$.day')=json_extract(spec,'$.day')
       AND coalesce(json_extract(data,'$.round'),0)=json_extract(spec,'$.round')
       AND json_extract(data,'$.stock')=json_extract(spec,'$.stock')
       AND json_extract(data,'$.bank') IS json_extract(spec,'$.bank')
       AND (code<>? OR EXISTS(SELECT 1 FROM json_each(rooms.data,'$.players') WHERE json_extract(value,'$.token')=?)))
     UPDATE rooms SET version=version+1,
       data=json_set(data,'$.stock',json((SELECT json_extract(spec,'$.nextStock') FROM edits WHERE k=rooms.code)),
       '$.bank',json((SELECT json_extract(spec,'$.nextBank') FROM edits WHERE k=rooms.code)))
     WHERE code IN (SELECT code FROM matches) AND (SELECT count(*) FROM matches)=?`)
     .bind(JSON.stringify(edits),arenaKey(code,team),token,pair.length).run()
   if(updated.meta.changes===pair.length)return {...snapshot(),message:m.bank.notice}
 }
 return {error:'창고가 바뀌었어요. 수량을 확인하고 다시 시도하세요.'}
}
