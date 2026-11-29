'use strict';
/* Review a prepared weighing file before creating normal audited sessions. */
(() => {
 Object.assign(words,{
  weightImportTitle:['匯入秤重資料','Nhập dữ liệu cân'],
  weightImportHint:['選擇整理好的秤重資料，先核對各棟批次及既有紀錄，再儲存。','Chọn dữ liệu cân đã chuẩn bị; kiểm tra chuồng, lứa và bản ghi cũ trước khi lưu.'],
  weightImportFile:['選擇秤重資料檔（JSON）','Chọn tệp dữ liệu cân (JSON)'],
  weightImportCheck:['核對資料','Kiểm tra dữ liệu'],
  weightImportSave:['儲存可登記的秤重資料','Lưu dữ liệu cân có thể ghi'],
  weightImportChoose:['請選擇批次','Chọn lứa'],
  weightImportReady:['可登記','Có thể ghi'],
  weightImportExisting:['同棟批次及日期已有秤重，請先核對，這筆不會重複新增。','Đã có dữ liệu cùng lứa và ngày; kiểm tra trước, mục này không được thêm.'],
  weightImportChecking:['正在核對既有紀錄…','Đang kiểm tra bản ghi cũ…'],
  weightImportDone:['登記完成','Đã ghi xong'],
  weightImportBad:['資料檔格式不正確，請使用整理好的秤重資料檔。','Tệp không hợp lệ; hãy chọn tệp dữ liệu cân đã chuẩn bị.'],
  weightImportFailed:['未能完成，已儲存的資料會保留。請重新核對後再試。','Chưa hoàn tất; dữ liệu đã lưu được giữ lại. Hãy kiểm tra và thử lại.'],
  weightImportMissing:['請先選擇每筆資料的批次，再按「核對資料」。','Chọn lứa cho từng mục rồi nhấn kiểm tra.'],
  weightImportNone:['沒有可登記的資料。','Không có dữ liệu có thể ghi.'],
  weightImportReadOnly:['此帳號沒有登記權限。','Tài khoản này không có quyền ghi.'],
  weightImportSummary:['已儲存 {saved} 筆；{existing} 筆同日已有紀錄，未重複新增。','Đã lưu {saved} mục; bỏ qua {existing} mục đã có dữ liệu cùng ngày.']
 });
 Object.assign(errorWords,{weighing_day_exists:['同棟批次及日期已新增秤重，請重新核對。','Đã có dữ liệu cân cho lứa và ngày này; kiểm tra lại.']});
 const section=document.createElement('details');section.id='weighing-import';section.className='card';
 section.innerHTML='<summary data-i="weightImportTitle"></summary><p class="hint" data-i="weightImportHint"></p><label><span data-i="weightImportFile"></span><input id="weighing-import-file" type="file" accept=".json,application/json"></label><button type="button" id="weighing-import-check" data-i="weightImportCheck"></button><div id="weighing-import-list"></div><p id="weighing-import-status" role="status"></p><button type="button" class="primary" id="weighing-import-save" data-i="weightImportSave" hidden></button>';
 document.querySelector('#page-weights').prepend(section);
 section.querySelectorAll('[data-i]').forEach(e=>e.textContent=t(e.dataset.i));
 const file=section.querySelector('#weighing-import-file'),check=section.querySelector('#weighing-import-check'),list=section.querySelector('#weighing-import-list'),status=section.querySelector('#weighing-import-status'),save=section.querySelector('#weighing-import-save');
 let sessions=[],busy=false,reviewed=false;
 function valid(s){
  return s&&typeof s.barn==='string'&&typeof s.batch==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s.date)&&Number.isFinite(s.age_days)&&s.age_days>=0&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s.session_id)&&Array.isArray(s.pens)&&s.pens.length>0&&s.pens.length<=100&&s.pens.every(p=>typeof p.pen==='string'&&['head','middle','tail',''].includes(p.section)&&Array.isArray(p.individual_kg)&&p.individual_kg.length>0&&p.individual_kg.length<=20000&&p.individual_kg.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>0));
 }
 function candidates(s){
  const barns=new Set((data?.barns||[]).filter(b=>b.name.trim()===s.barn.trim()).map(b=>b.id));
  return (data?.batches||[]).filter(b=>barns.has(b.barn_id)&&b.entry_date<=s.date&&(me.role==='admin'||b.status!=='ended'));
 }
 function draw(){
  list.replaceChildren();
  sessions.forEach((item,i)=>{
   const row=document.createElement('section');row.className='weighing-import-row';
   const title=document.createElement('strong');const n=item.source.pens.reduce((a,p)=>a+p.individual_kg.length,0);
   title.textContent=`${item.source.barn} · ${item.source.batch} · ${item.source.date} · ${item.source.age_days/7} 週 · ${n} 頭`;
   const select=document.createElement('select');select.setAttribute('aria-label',item.source.barn+' '+t('weightImportChoose'));select.add(new Option(t('weightImportChoose'),''));
   for(const b of candidates(item.source))select.add(new Option(`${b.name} · ${b.entry_date}${b.status==='ended'?' · 已結束':''}`,b.id));
   select.value=item.batch||'';select.disabled=busy||item.done;
   select.onchange=()=>{item.batch=select.value;item.existing=null;reviewed=false;save.hidden=true;row.querySelector('p').textContent='';};
   const info=document.createElement('p');info.className='hint';info.textContent=item.done?t('weightImportDone'):item.existing===true?t('weightImportExisting'):item.existing===false?t('weightImportReady'):'';
   row.append(title,select,info);list.append(row);
  });
 }
 async function findExisting(item){
  const q=new URLSearchParams({batch_id:item.batch,from:item.source.date,to:item.source.date});
  const rows=await api('/api/weights?'+q);return rows.length>0;
 }
 check.onclick=async()=>{
  if(busy||!me)return;if(me.role==='viewer'){status.textContent=t('weightImportReadOnly');return;}
  busy=true;check.disabled=true;file.disabled=true;
  try{
   if(!sessions.length){
    if(!file.files[0]||file.files[0].size>2097152)throw Error('bad');
    const parsed=JSON.parse(await file.files[0].text());if(!Array.isArray(parsed.sessions)||!parsed.sessions.length||parsed.sessions.length>100||!parsed.sessions.every(valid))throw Error('bad');
    const ids=parsed.sessions.map(s=>s.session_id);if(new Set(ids).size!==ids.length)throw Error('bad');
    sessions=parsed.sessions.map(source=>{const found=candidates(source).filter(b=>b.name.trim()===source.batch.trim());return {source,batch:found.length===1?found[0].id:'',existing:null,done:false};});
    reviewed=false;save.hidden=true;status.textContent='';draw();
   }
   await review();
  }catch(error){save.hidden=true;status.textContent=error.message==='bad'?t('weightImportBad'):messageError(error);}
  finally{busy=false;check.disabled=false;file.disabled=false;draw();}
 };
 async function review(){
  if(sessions.some(item=>!item.done&&!item.batch)){status.textContent=t('weightImportMissing');return false;}
  status.textContent=t('weightImportChecking');
  for(const item of sessions)if(!item.done)item.existing=await findExisting(item);
  reviewed=true;draw();const ready=sessions.filter(item=>!item.done&&!item.existing).length;save.hidden=!ready;status.textContent=ready?`${ready} ${t('weightImportReady')}`:t('weightImportNone');return ready>0;
 }
 save.onclick=async()=>{
  if(busy||!reviewed||!me||me.role==='viewer'||pending)return;busy=true;save.disabled=true;check.disabled=true;file.disabled=true;draw();
  const current=me.id;
  try{
   for(const item of sessions){
    if(item.done||item.existing)continue;
    if(me?.id!==current)throw Error('user changed');
    if(await findExisting(item)){item.existing=true;continue;}
    const source=item.source,body={session_id:source.session_id,date:source.date,batch_id:item.batch,age_days:source.age_days,pens:source.pens,representative:false,reject_existing_day:true,note:'來源：豬隻秤重表.xlsx / '+String(source.sheet||'').slice(0,80)};
    await api('/api/weighings',{method:'POST',body:JSON.stringify(body),headers:{'Idempotency-Key':source.session_id}});item.done=true;draw();
   }
   await refresh();reviewed=false;save.hidden=true;status.textContent=t('weightImportSummary').replace('{saved}',sessions.filter(item=>item.done).length).replace('{existing}',sessions.filter(item=>item.existing).length);
  }catch(error){reviewed=false;save.hidden=true;status.textContent=t('weightImportFailed')+' '+messageError(error);}
  finally{busy=false;save.disabled=false;check.disabled=false;file.disabled=false;draw();}
 };
 file.addEventListener('change',()=>{sessions=[];reviewed=false;save.hidden=true;list.replaceChildren();status.textContent='';});
 document.addEventListener('pigledger:logout',()=>{sessions=[];reviewed=false;save.hidden=true;file.value='';list.replaceChildren();status.textContent='';});
})();
