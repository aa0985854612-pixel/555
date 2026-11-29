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
  feedCopyBarnMissing:['未指定棟舍','Chưa chọn chuồng'],
  feedCopySearchTitle:['查詢並複製叫料清單','Tìm và sao chép danh sách cám'],
  feedCopySearchHint:['選日期和廠商，查詢已正式登記的飼料，再複製清單。','Chọn ngày và nhà cung cấp để tìm và sao chép cám đã ghi.'],
  feedCopySearch:['查詢清單','Tìm danh sách'],
  feedCopySearchLoading:['正在查詢…','Đang tìm…'],
  feedCopySearchEmpty:['這個日期和廠商沒有已登記的飼料。','Không có cám đã ghi cho ngày và nhà cung cấp này.'],
  feedCopyVendorChoose:['請選擇廠商','Chọn nhà cung cấp']
 });
 const dialog=document.createElement('dialog');dialog.id='feed-copy-dialog';dialog.setAttribute('aria-labelledby','feed-copy-title');
 dialog.innerHTML='<div class="section-row"><h2 id="feed-copy-title"></h2><button type="button" id="feed-copy-close"></button></div><p id="feed-copy-hint" class="hint"></p><div id="feed-copy-groups"></div><p id="feed-copy-status" role="status"></p>';
 document.body.append(dialog);
 const title=dialog.querySelector('#feed-copy-title'),hint=dialog.querySelector('#feed-copy-hint'),close=dialog.querySelector('#feed-copy-close'),groups=dialog.querySelector('#feed-copy-groups'),status=dialog.querySelector('#feed-copy-status');
 close.onclick=()=>dialog.close();
 let searchSerial=0;
 document.addEventListener('pigledger:logout',()=>{searchSerial++;dialog.close();groups.replaceChildren();searchResults.replaceChildren();searchStatus.textContent='';searchForm.reset();searchDate.value=today();vendorOptions();});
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
 function messageText(date,vendor,records){
  return dateText(date)+'\n'+vendor+'\n\n'+records.map(record=>{
   const [barn,bin]=barnAndBin(record),item=(record.item||'').trim()||t('feedCopyTypeMissing');
   return barn+' '+item+'\n'+fmtFeed(record.kg/1000)+'噸'+bin;
  }).join('\n');
 }
 function copyButton(text,feedback){
  const button=document.createElement('button');button.type='button';button.textContent=t('feedCopyButton');
  button.onclick=async()=>{try{await navigator.clipboard.writeText(text.value);feedback.textContent=t('feedCopySuccess');}catch(error){text.focus();text.select();feedback.textContent=t('feedCopyManual');}};
  return button;
 }
 function show(records){
  if(!records.length||!me)return;
  const lists=new Map();
  for(const record of records){
   const vendor=(record.vendor||'').trim()||t('feedCopyVendorMissing'),date=record.date,key=JSON.stringify([date,vendor]);
   if(!lists.has(key))lists.set(key,{date,vendor,records:[]});
   lists.get(key).records.push(record);
  }
  title.textContent=t('feedCopyTitle');hint.textContent=t('feedCopyHint');close.textContent=t('feedCopyClose');status.textContent='';groups.replaceChildren();
  for(const {date,vendor,records} of lists.values()){
   const section=document.createElement('section');section.className='feed-copy-group';
   const heading=document.createElement('h3');heading.textContent=vendor;
   const text=document.createElement('textarea');text.readOnly=true;text.rows=Math.min(12,Math.max(4,records.length*2+3));text.setAttribute('aria-label',vendor+' '+t('feedCopyTitle'));text.value=messageText(date,vendor,records);
   section.append(heading,text,copyButton(text,status));groups.append(section);
  }
  if(!dialog.open)dialog.showModal();
 }
 // Keep historical photo drafts and their existing links available in settings.
 const drafts=document.querySelector('#feed-drafts');if(drafts)document.querySelector('#page-settings').append(drafts);
 const search=document.createElement('section');search.className='card';search.id='feed-copy-search';
 search.innerHTML=`<h2 data-i="feedCopySearchTitle"></h2><p class="hint" data-i="feedCopySearchHint"></p><form id="feed-copy-search-form"><div class="grid"><label><span data-i="date"></span><input type="date" name="date" required></label><label><span data-i="feedVendor"></span><select name="vendor" required></select></label></div><button type="submit" data-i="feedCopySearch"></button></form><div id="feed-copy-search-results"></div><p id="feed-copy-search-status" role="status"></p>`;
 document.querySelector('#page-feed').prepend(search);
 const searchForm=search.querySelector('form'),searchDate=searchForm.elements.date,searchVendor=searchForm.elements.vendor,searchResults=search.querySelector('#feed-copy-search-results'),searchStatus=search.querySelector('#feed-copy-search-status');
 search.querySelectorAll('[data-i]').forEach(element=>{element.textContent=t(element.dataset.i);});
 searchDate.value=today();
 function vendorOptions(){
  const selected=searchVendor.value,values=new Set(['新農科','養全']);
  for(const row of [...(data?.feed_orders||[]),...(data?.feed_bins||[])])if(row.vendor?.trim())values.add(row.vendor.trim());
  for(const barn of data?.barns||[])if(barn.feed_vendor?.trim())values.add(barn.feed_vendor.trim());
  searchVendor.replaceChildren(new Option(t('feedCopyVendorChoose'),''));
  [...values].sort((a,b)=>a.localeCompare(b,'zh-Hant')).forEach(value=>searchVendor.add(new Option(value,value)));
  if(selected)searchVendor.value=selected;
 }
 function clearSearch(){searchSerial++;searchResults.replaceChildren();searchStatus.textContent='';}
 searchDate.addEventListener('change',clearSearch);searchVendor.addEventListener('change',clearSearch);searchVendor.addEventListener('focus',vendorOptions);
 searchForm.addEventListener('submit',async event=>{
  event.preventDefault();if(!me||!searchForm.reportValidity())return;
  const date=searchDate.value,vendor=searchVendor.value,user=me.id,mine=++searchSerial;
  searchResults.replaceChildren();searchStatus.textContent=t('feedCopySearchLoading');
  try{
   const params=new URLSearchParams({from:date,to:date,vendor}),records=await api('/api/feed_orders?'+params);
   if(mine!==searchSerial||me?.id!==user)return;
   if(!records.length){searchStatus.textContent=t('feedCopySearchEmpty');return;}
   const text=document.createElement('textarea');text.readOnly=true;text.rows=Math.min(12,Math.max(4,records.length*2+3));text.setAttribute('aria-label',vendor+' '+t('feedCopyTitle'));text.value=messageText(date,vendor,records);
   const section=document.createElement('div');section.className='feed-copy-group';section.append(text,copyButton(text,searchStatus));searchResults.append(section);searchStatus.textContent='';
  }catch(error){if(mine===searchSerial&&me?.id===user)searchStatus.textContent=messageError(error);}
 });
 vendorOptions();
 document.addEventListener('pigledger:feed-bulk-saved',event=>{
  const orders=data?.feed_orders||[],records=(event.detail.ids||[]).map(id=>orders.find(row=>row.id===id)).filter(Boolean);
  show(records);
 });
 document.addEventListener('pigledger:feed-order-saved',event=>{
  const record=data?.feed_orders?.find(row=>row.id===event.detail.id);if(record)show([record]);
 });
})();
