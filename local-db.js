import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
export function database(){
 const sqlite=new DatabaseSync(':memory:')
 sqlite.exec(readFileSync(new URL('./drizzle/0000_rooms.sql',import.meta.url),'utf8'))
 return {prepare(sql){
   const stmt=sqlite.prepare(sql)
   return {bind(...args){return {all:()=>({results:stmt.all(...args)}),first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})}}}
 }}
}
