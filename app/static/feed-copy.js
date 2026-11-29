'use strict';
/* Build supplier messages only from the records successfully saved this time. */
(() => {
 Object.assign(words,{
  feedCopyTitle:['複製叫料清單','Sao chép danh sách đặt cám'],
  feedCopyClose:['關閉','Đóng'],
  feedCopyHint:['已儲存。每個廠商分開複製，貼上後請再核對。','Đã lưu. Sao chép riêng từng nhà cung cấp và kiểm tra trước khi gửi.'],
  feedCopyButton:['複製這份清單','Sao chép danh sách này'],
  feedCopySuccess:['已複製清單','Đã sao chép danh sách'],
  feedCopyManual:['無法自動複製，請長按選取清單後複製。','Không thể tự sao chép; hãy chọn văn bản để sao chép.'],
  feedCopyVendorMissing:['未填廠商','Chưa điền nhà cung cấp'],
  feedCopyTypeMissing:['未填料別','Chưa điền loại cám'],
  feedCopyBarnMissing:['未指定棟舍','Chưa chọn chuồng']
 });
 const dialog=document.createElement('dialog');dialog.id='feed-copy-dialog';dialog.setAttribute('aria-labelledby','feed-copy-title');
 dialog.innerHTML='<div class="section-row"><h2 id="feed-copy-title"></h2><button type="button" id="feed-copy-close"></button></div><p id="feed-copy-hint" class="hint"></p><div id="feed-copy-groups"></div><p id="feed-copy-status" role="status"></p>';
 document.body.append(dialog);
 const title=dialog.querySelector('#feed-copy-title'),hint=dialog.querySelector('#feed-copy-hint'),close=dialog.querySelector('#feed-copy-close'),groups=dialog.querySelector('#feed-copy-groups'),status=dialog.querySelector('#feed-copy-status');
 close.onclick=()=>dialog.close();
 document.addEventListener('pigledger:logout',()=>{dialog.close();groups.replaceChildren();});
 function barnAndBin(record){
  const bin=record.feed_bin_snapshot||data?.feed_bins?.find(b=>b.id===record.feed_bin_id);
  if(bin){
   const name=String(bin.name||''),label=String(feedBinLabel(bin)||'');
   const dual=name.match(/^(\d+)-\d+$/);
   if(dual)return [dual[1]+'棟','（下'+name+'）'];
   if(/^\d+$/.test(label))return [label+'棟',''];
   const barns=(bin.barn_ids||[]).map(id=>data?.barns?.find(b=>b.id===id)?.name).filter(Boolean);
   return [barns.join('、')||label||t('feedCopyBarnMissing'),name?'（下'+name+'）':''];
  }
  const ids=[...(record.target_batch_ids||[]),...(record.allocations||[]).map(a=>a.batch_id)];
  const barns=[...new Set(ids.map(id=>data?.batches?.find(b=>b.id===id)?.barn_id).map(id=>data?.barns?.find(b=>b.id===id)?.name).filter(Boolean))];
  return [barns.join('、')||t('feedCopyBarnMissing'),''];
 }
 function dateText(date){
  const [year,month,day]=date.split('-').map(Number),weekday=['日','一','二','三','四','五','六'][new Date(Date.UTC(year,month-1,day)).getUTCDay()];
  return month+'/'+day+'（'+weekday+'）';
 }
 function show(records){
  if(!records.length||!me)return;
  const lists=new Map();
  for(const record of records){
   const vendor=(record.vendor||'').trim()||t('feedCopyVendorMissing'),date=record.date,key=JSON.stringify([date,vendor]);
   if(!lists.has(key))lists.set(key,{date,vendor,lines:[]});
   const [barn,bin]=barnAndBin(record),item=(record.item||'').trim()||t('feedCopyTypeMissing');
   lists.get(key).lines.push(barn+' '+item+'\n'+fmtFeed(record.kg/1000)+'噸'+bin);
  }
  title.textContent=t('feedCopyTitle');hint.textContent=t('feedCopyHint');close.textContent=t('feedCopyClose');status.textContent='';groups.replaceChildren();
  for(const {date,vendor,lines} of lists.values()){
   const section=document.createElement('section');section.className='feed-copy-group';
   const heading=document.createElement('h3');heading.textContent=vendor;
   const text=document.createElement('textarea');text.readOnly=true;text.rows=Math.min(12,Math.max(4,lines.length*2+3));text.setAttribute('aria-label',vendor+' '+t('feedCopyTitle'));text.value=dateText(date)+'\n'+vendor+'\n\n'+lines.join('\n');
   const button=document.createElement('button');button.type='button';button.textContent=t('feedCopyButton');
   button.onclick=async()=>{try{await navigator.clipboard.writeText(text.value);status.textContent=t('feedCopySuccess');}catch(error){text.focus();text.select();status.textContent=t('feedCopyManual');}};
   section.append(heading,text,button);groups.append(section);
  }
  if(!dialog.open)dialog.showModal();
 }
 document.addEventListener('pigledger:feed-bulk-saved',event=>{
  const orders=data?.feed_orders||[],records=(event.detail.ids||[]).map(id=>orders.find(row=>row.id===id)).filter(Boolean);
  show(records);
 });
 document.addEventListener('pigledger:feed-order-saved',event=>{
  const record=data?.feed_orders?.find(row=>row.id===event.detail.id);if(record)show([record]);
 });
})();
