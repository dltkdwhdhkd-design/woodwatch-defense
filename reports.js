const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const fields=[['builds','건설'],['repairs','수리'],['gathered','채집'],['attacks','공격'],['damage','피해량'],['kills','처치']]
export function reportView(report,label='',compact=false){
 if(!report)return ''
 const {rows,totals,defenses,kills,mvps}=report
 const stats=fields.map(([k,t])=>'<span>'+t+' <b>'+(k==='kills'?kills:totals[k])+'</b></span>').join('')
 const award=mvps.length?(mvps.length>1?'공동 ':'')+'MVP · '+mvps.map(safe).join(' / '):'MVP · 기여 기록 없음'
 const header='<div class="awardTitle"><strong>'+label+'</strong><b>'+award+'</b></div><div class="teamStats">'+stats+'</div>'
 const details='<div class="materials">목재 '+totals.wood+' · 돌 '+totals.stone+' · 수정 '+totals.gems+'<br>강화 '+totals.upgrades+'회 · 수리 +'+totals.healed+' HP · 구조 '+(totals.rescues||0)+'회 · 방어 시설 '+defenses+'처치</div>'+
   '<div class="reportTable"><table><thead><tr><th>대원</th>'+fields.map(([,v])=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+
   rows.map(r=>'<tr><th>'+safe(r.name)+'</th>'+fields.map(([k])=>'<td>'+r[k]+'</td>').join('')+'</tr>').join('')+
   '</tbody></table></div><details class="reportInfo"><summary>MVP 점수와 개인별 상세 기록</summary>건설·강화, 수리한 체력, 채집량, 직접 준 피해, 직접 처치에서 각자 기여한 비율을 항목별 100점으로 환산해 합산해요. 헛공격은 점수에 들어가지 않아요.'+
   rows.map(r=>'<div><b>'+safe(r.name)+' · '+r.points+'점</b><br>강화 '+r.upgrades+'회 · 수리 +'+r.healed+' HP · 구조 '+(r.rescues||0)+'회 · 목재 '+r.wood+' · 돌 '+r.stone+' · 수정 '+r.gems+'</div>').join('')+'</details>'
 return compact?'<details class="reportCard"><summary>'+header+'<small>개인 기록 보기</small></summary>'+details+'</details>':'<section class="reportCard">'+header+details+'</section>'
}
