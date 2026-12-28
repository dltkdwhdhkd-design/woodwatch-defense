import {legacyTeams,reconnectWindow} from './world.js'

// Only the last student seat on this browser. The teacher key stays tab-only.
// The server must also find the same unexpired participant before resuming.
export const seatKey='woodwatch.seat.v1'
export function readSeat(now=Date.now()){
 try{
   const value=localStorage.getItem(seatKey)
   if(!value)return null
   const s=JSON.parse(value)
   if(s&&typeof s.code==='string'&&/^[A-Z2-9]{6}$/.test(s.code)&&
      typeof s.token==='string'&&/^[a-f0-9]{32}$/.test(s.token)&&
      Number.isInteger(s.team)&&s.team>0&&s.team<=legacyTeams&&
      typeof s.name==='string'&&s.name.length<=8&&Number.isFinite(s.until)&&s.until>now)return s
   localStorage.removeItem(seatKey)
 }catch{}
 return null
}
export function saveSeat(code,team,token,name,owner,now=Date.now()){
 if(!team||!code)return
 try{localStorage.setItem(seatKey,JSON.stringify({code,team,token,name,owner,until:now+reconnectWindow}))}catch{}
}
export function clearSeat(code,token){
 const s=readSeat()
 if(s?.token===token&&s.code===code)try{localStorage.removeItem(seatKey)}catch{}
}
