'use strict';
/* Review a prepared weighing file before creating normal audited sessions. */
(() => {
 Object.assign(words,{
  weightImportTitle:['匯入秤重資料','Nhập dữ liệu cân'],
  weightImportHint:['選擇原本的 Excel 秤重表，先核對各棟批次及既有紀錄，再儲存。','Chọn bảng cân Excel; kiểm tra chuồng, lứa và bản ghi cũ trước khi lưu.'],
  weightImportFile:['選擇 Excel 秤重表','Chọn bảng cân Excel'],
  weightImportCheck:['核對資料','Kiểm tra dữ liệu'],
  weightImportSave:['儲存可登記的秤重資料','Lưu dữ liệu cân có thể ghi'],
  weightImportChoose:['請選擇批次','Chọn lứa'],
  weightImportReady:['可登記','Có thể ghi'],
  weightImportExisting:['同棟批次及日期已有秤重，請先核對，這筆不會重複新增。','Đã có dữ liệu cùng lứa và ngày; kiểm tra trước, mục này không được thêm.'],
  weightImportChecking:['正在核對既有紀錄…','Đang kiểm tra bản ghi cũ…'],
  weightImportDone:['登記完成','Đã ghi xong'],
  weightImportBad:['資料檔格式不正確，請選擇 Excel 秤重表。','Tệp không hợp lệ; hãy chọn bảng cân Excel.'],
  weightImportFailed:['未能完成，已儲存的資料會保留。請重新核對後再試。','Chưa hoàn tất; dữ liệu đã lưu được giữ lại. Hãy kiểm tra và thử lại.'],
  weightImportMissing:['請先選擇每筆資料的批次，再按「核對資料」。','Chọn lứa cho từng mục rồi nhấn kiểm tra.'],
  weightImportNone:['沒有可登記的資料。','Không có dữ liệu có thể ghi.'],
  weightImportReadOnly:['此帳號沒有登記權限。','Tài khoản này không có quyền ghi.'],
  weightImportSummary:['已儲存 {saved} 筆；{existing} 筆同日已有紀錄，未重複新增。','Đã lưu {saved} mục; bỏ qua {existing} mục đã có dữ liệu cùng ngày.'],
  weightImportAgeConflict:['表格和工作表名稱的週齡不同，請核對週齡。','Tuổi trong bảng và tên trang khác nhau; hãy kiểm tra.'],
  weightImportOtherDate:['日期填在另一欄，已採用表上唯一填寫的日期。','Ngày ở cột khác; đã dùng ngày duy nhất trên trang.'],
  weightImportAge:['秤重週齡','Tuổi khi cân']
 });
 Object.assign(errorWords,{weighing_day_exists:['同棟批次及日期已新增秤重，請重新核對。','Đã có dữ liệu cân cho lứa và ngày này; kiểm tra lại.'],invalid_weighing_workbook:['無法讀取秤重表，請確認日期、批次、棟舍與重量資料。','Không thể đọc bảng cân; kiểm tra ngày, lứa, chuồng và cân nặng.']});
 const section=document.createElement('details');section.id='weighing-import';section.className='card';
 section.innerHTML='<summary data-i="weightImportTitle"></summary><p class="hint" data-i="weightImportHint"></p><label><span data-i="weightImportFile"></span><input id="weighing-import-file" type="file" accept=".xlsx,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/json"></label><button type="button" id="weighing-import-check" data-i="weightImportCheck"></button><div id="weighing-import-list"></div><p id="weighing-import-status" role="status"></p><button type="button" class="primary" id="weighing-import-save" data-i="weightImportSave" hidden></button>';
 document.querySelector('#page-weights').prepend(section);
 section.querySelectorAll('[data-i]').forEach(e=>e.textContent=t(e.dataset.i));
 const file=section.querySelector('#weighing-import-file'),check=section.querySelector('#weighing-import-check'),list=section.querySelector('#weighing-import-list'),status=section.querySelector('#weighing-import-status'),save=section.querySelector('#weighing-import-save');
 let sessions=[],busy=false,reviewed=false;
 function valid(s){
  return s&&typeof s.barn==='string'&&typeof s.batch==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s.date)&&Number.isFinite(s.age_days)&&s.age_days>=0&&(!s.age_options||Array.isArray(s.age_options)&&s.age_options.every(n=>Number.isInteger(n)&&n>=0&&n<=100))&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s.session_id)&&Array.isArray(s.pens)&&s.pens.length>0&&s.pens.length<=100&&s.pens.every(p=>typeof p.pen==='string'&&['head','middle','tail',''].includes(p.section)&&Array.isArray(p.individual_kg)&&p.individual_kg.length>0&&p.individual_kg.length<=20000&&p.individual_kg.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>0));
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
   title.textContent=`${item.source.barn} · ${item.source.batch} · ${item.source.date} · ${n} 頭`;
   const select=document.createElement('select');select.setAttribute('aria-label',item.source.barn+' '+t('weightImportChoose'));select.add(new Option(t('weightImportChoose'),''));
   for(const b of candidates(item.source))select.add(new Option(`${b.name} · ${b.entry_date}${b.status==='ended'?' · 已結束':''}`,b.id));
   select.value=item.batch||'';select.disabled=busy||item.done;
   select.onchange=()=>{item.batch=select.value;item.existing=null;reviewed=false;save.hidden=true;row.querySelector('p').textContent='';};
   const info=document.createElement('p');info.className='hint';info.textContent=item.done?t('weightImportDone'):item.existing===true?t('weightImportExisting'):item.existing===false?t('weightImportReady'):'';
   row.append(title,select);
   if(item.source.age_options?.length){
    const label=document.createElement('label');label.textContent=t('weightImportAgeConflict')+' '+t('weightImportAge');
    const ages=document.createElement('select');ages.setAttribute('aria-label',item.source.barn+' '+t('weightImportAge'));
    item.source.age_options.forEach(age=>ages.add(new Option(age+' 週',String(age*7))));ages.value=String(item.age_days);ages.disabled=busy||item.done;
    ages.onchange=()=>{item.age_days=Number(ages.value);reviewed=false;save.hidden=true;};label.append(ages);row.append(label);
   }else{const age=document.createElement('span');age.textContent=t('weightImportAge')+'：'+item.age_days/7+' 週';row.append(age);}
   if(item.source.date_from_other_column){const note=document.createElement('p');note.className='hint';note.textContent=t('weightImportOtherDate');row.append(note);}
   row.append(info);list.append(row);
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
    let parsed;
    if(/\.xlsx$/i.test(file.files[0].name)){
     const bytes=new Uint8Array(await file.files[0].arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768));
     parsed=await api('/api/weighing-import/preview',{method:'POST',body:JSON.stringify({base64:btoa(raw)})});
    }else parsed=JSON.parse(await file.files[0].text());
    if(!Array.isArray(parsed.sessions)||!parsed.sessions.length||parsed.sessions.length>100||!parsed.sessions.every(valid))throw Error('bad');
    const ids=parsed.sessions.map(s=>s.session_id);if(new Set(ids).size!==ids.length)throw Error('bad');
    sessions=parsed.sessions.map(source=>{const found=candidates(source).filter(b=>b.name.trim()===source.batch.trim());return {source,age_days:source.age_days,batch:found.length===1?found[0].id:'',existing:null,done:false};});
    reviewed=false;save.hidden=true;status.textContent='';draw();
   }
   await review();
  }catch(error){save.hidden=true;status.textContent=error.message==='bad'||error instanceof SyntaxError?t('weightImportBad'):messageError(error);}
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
    const source=item.source,body={session_id:source.session_id,date:source.date,batch_id:item.batch,age_days:item.age_days,pens:source.pens,representative:false,reject_existing_day:true,note:'來源：豬隻秤重表.xlsx / '+String(source.sheet||'').slice(0,80)};
    await api('/api/weighings',{method:'POST',body:JSON.stringify(body),headers:{'Idempotency-Key':source.session_id}});item.done=true;draw();
   }
   await refresh();reviewed=false;save.hidden=true;status.textContent=t('weightImportSummary').replace('{saved}',sessions.filter(item=>item.done).length).replace('{existing}',sessions.filter(item=>item.existing).length);
  }catch(error){reviewed=false;save.hidden=true;status.textContent=t('weightImportFailed')+' '+messageError(error);}
  finally{busy=false;save.disabled=false;check.disabled=false;file.disabled=false;draw();}
 };
 file.addEventListener('change',()=>{sessions=[];reviewed=false;save.hidden=true;list.replaceChildren();status.textContent='';});
 document.addEventListener('pigledger:logout',()=>{sessions=[];reviewed=false;save.hidden=true;file.value='';list.replaceChildren();status.textContent='';});
})();
