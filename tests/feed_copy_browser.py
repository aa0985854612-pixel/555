"""Saved feed orders open separate copyable supplier messages."""
import sys,tempfile,threading,uuid
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from app.server import Server
from app.store import Store
with tempfile.TemporaryDirectory() as tmp:
 store=Store(Path(tmp)/'db');user=store.create_user('owner','83000011')
 def add(kind,**values):return store.mutate(user,kind,values,str(uuid.uuid4()))
 barns={};bins={}
 for name,bin_name,vendor in [('15','15-2','新農科'),('5','5','新農科'),('7','7','養全')]:
  barn=add('barns',name=name+'棟',feed_vendor=vendor);barns[name]=barn
  add('batches',name='BATCH-'+name,barn_id=barn['id'],entry_date='2026-11-27',entry_count=100,status='active')
  bins[name]=add('feed_bins',name=bin_name,barn_ids=[barn['id']],vendor=vendor,active=True)
 historic_barn=add('barns',name='10棟',feed_vendor='新農科')
 historic_batch=add('batches',name='HISTORY',barn_id=historic_barn['id'],entry_date='2026-11-20',entry_count=100,status='active')
 historic_bin=add('feed_bins',name='10',barn_ids=[historic_barn['id']],vendor='新農科',active=True)
 add('feed_orders',date='2026-11-27',kg=4000,display_unit='ton',vendor='新農科',item='仔豬料',feed_bin_id=historic_bin['id'],target_batch_ids=[historic_batch['id']])
 server=Server(('127.0.0.1',0),store);threading.Thread(target=server.serve_forever,daemon=True).start()
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True);errors=[];page.on('pageerror',lambda error:(errors.append(str(error)),print('BROWSER ERROR',error,flush=True)))
   page.goto('http://127.0.0.1:'+str(server.server_port));page.locator('#login-form [name=username]').fill('owner');page.locator('#login-form [name=password]').fill('83000011');page.locator('#login-form button').click();page.wait_for_selector('#workspace:not([hidden])');page.locator('nav [href="#feed"]').click()
   page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.copied=value}}})")
   form=page.locator('#feed-order-form');form.locator('[name=date]').fill('2026-11-27')
   for barn,tons,item,vendor in [('15',6,'哺乳二期料','新農科'),('5',2,'大豬料','新農科'),('7',4,'仔豬料','養全')]:
    form.locator('[name=barn_id]').select_option(barns[barn]['id']);form.locator('[name=feed_bin_id]').select_option(bins[barn]['id']);form.locator('[name=item]').select_option(item);form.locator('[name=vendor]').select_option(vendor);form.locator('[name=amount]').fill(str(tons));page.locator('#feed-bulk-add').click();page.wait_for_function('()=>document.querySelector("#feed-order-form [name=amount]").value===""')
   assert len(store.snapshot()['feed_orders'])==1
   search=page.locator('#feed-copy-search');search.locator('[name=date]').fill('2026-11-27');search.locator('[name=vendor]').select_option('新農科');search.locator('button[type=submit]').click();search.locator('textarea').wait_for()
   assert search.locator('textarea').input_value()=='11/27（五）\n新農科\n\n10棟 仔豬料\n4噸'
   for width in (320,390,768):
    page.set_viewport_size({'width':width,'height':844});assert search.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
   page.set_viewport_size({'width':390,'height':844})
   page.locator('#feed-bulk-review').click();page.wait_for_selector('#feed-bulk-dialog[open]');page.locator('#feed-bulk-confirm').click();page.wait_for_selector('#feed-copy-dialog[open]',timeout=5000)
   assert len(store.snapshot()['feed_orders'])==4
   groups=page.locator('#feed-copy-dialog .feed-copy-group');assert groups.count()==2
   expected='11/27（五）\n新農科\n\n15棟 哺乳二期料\n6噸（下15-2）\n5棟 大豬料\n2噸'
   assert groups.nth(0).locator('textarea').input_value()==expected
   assert groups.nth(1).locator('textarea').input_value()=='11/27（五）\n養全\n\n7棟 仔豬料\n4噸'
   for width in (320,390,768):
    page.set_viewport_size({'width':width,'height':844});assert page.locator('#feed-copy-dialog').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
   page.set_viewport_size({'width':390,'height':844})
   groups.nth(0).locator('button').click();assert page.evaluate('copied')==expected
   page.evaluate("()=>{navigator.clipboard.writeText=async()=>{throw new Error('blocked')}}");groups.nth(1).locator('button').click();assert '無法自動複製' in page.locator('#feed-copy-status').inner_text()
   assert groups.nth(1).locator('textarea').evaluate('(e)=>e.selectionStart===0&&e.selectionEnd===e.value.length')
   page.locator('#feed-copy-close').click()
   assert page.locator('#page-feed #feed-drafts').count()==0 and page.locator('#page-settings #feed-drafts').count()==1
   page.evaluate("()=>{navigator.clipboard.writeText=async value=>{window.copied=value}}")
   search=page.locator('#feed-copy-search');search.locator('[name=date]').fill('2026-11-27');search.locator('[name=vendor]').select_option('新農科');search.locator('button[type=submit]').click();search.locator('textarea').wait_for()
   old_list=search.locator('textarea').input_value();assert '11/27（五）\n新農科' in old_list and '15棟 哺乳二期料\n6噸（下15-2）' in old_list and '5棟 大豬料\n2噸' in old_list and '10棟 仔豬料\n4噸' in old_list and '7棟' not in old_list
   search.locator('.feed-copy-group button').click();assert page.evaluate('copied')==old_list
   search.locator('[name=vendor]').select_option('養全');assert search.locator('textarea').count()==0;search.locator('button[type=submit]').click();search.locator('textarea').wait_for();assert search.locator('textarea').input_value()=='11/27（五）\n養全\n\n7棟 仔豬料\n4噸'
   search.locator('[name=date]').fill('2026-11-26');assert search.locator('textarea').count()==0;search.locator('button[type=submit]').click();page.wait_for_function("()=>document.querySelector('#feed-copy-search-status').textContent.includes('沒有已登記')");assert search.locator('textarea').count()==0
   page.reload();page.wait_for_selector('#workspace:not([hidden])');page.locator('nav [href="#feed"]').click();search=page.locator('#feed-copy-search');search.locator('[name=date]').fill('2026-11-27');search.locator('[name=vendor]').select_option('新農科');search.locator('button[type=submit]').click();search.locator('textarea').wait_for();assert search.locator('textarea').input_value()==old_list
   # A single confirmed order also opens a copyable message, never an earlier order.
   form.locator('[name=date]').fill('2026-11-28');form.locator('[name=barn_id]').select_option(barns['5']['id']);form.locator('[name=feed_bin_id]').select_option(bins['5']['id']);form.locator('[name=item]').select_option('大豬料');form.locator('[name=vendor]').select_option('新農科');form.locator('[name=amount]').fill('1');form.locator('button.primary').click();page.wait_for_selector('#feed-review-dialog[open]');page.locator('#feed-review-confirm').click();page.wait_for_selector('#feed-copy-dialog[open]',timeout=5000)
   assert page.locator('#feed-copy-dialog .feed-copy-group textarea').input_value()=='11/28（六）\n新農科\n\n5棟 大豬料\n1噸'
   assert not errors,errors
   browser.close()
 finally:server.shutdown();server.server_close()
print('PASS saved feed orders produce correctly grouped, dated and copyable supplier lists')
