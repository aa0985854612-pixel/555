"""Review and import weighing sessions under the signed-in farm account."""
import json,sys,tempfile,threading,uuid
from datetime import datetime
from openpyxl import Workbook
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from app.server import Server
from app.store import Store
from app.operations import save_weighing
with tempfile.TemporaryDirectory() as tmp:
 store=Store(Path(tmp)/'db');user=store.create_user('owner','83000011');store.create_user('reader','83000012','viewer')
 def add(kind,**values):return store.mutate(user,kind,values,str(uuid.uuid4()))
 barns=[add('barns',name=str(i)+'棟') for i in (5,6,7)]
 batches=[add('batches',name='JD-'+str(i),barn_id=b['id'],entry_date='2026-09-01',entry_count=100,status='active') for i,b in zip((5,6,7),barns)]
 pens=[{'pen':'2A','section':'head','individual_kg':[60,61]},{'pen':'4B','section':'middle','individual_kg':[55,56]}]
 save_weighing(store,user,{'session_id':str(uuid.uuid4()),'date':'2026-11-14','batch_id':batches[1]['id'],'age_days':154,'pens':pens},str(uuid.uuid4()))
 sessions=[{'barn':str(i)+'棟','batch':name,'date':'2026-11-14','age_days':154,'session_id':str(uuid.uuid4()),'pens':pens,'sheet':str(i)} for i,name in [(5,'JD-5'),(6,'JD-6'),(7,'not-an-exact-match')]]
 path=Path(tmp)/'weighings.json';path.write_text(json.dumps({'sessions':sessions}),encoding='utf8')
 server=Server(('127.0.0.1',0),store);threading.Thread(target=server.serve_forever,daemon=True).start()
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page(viewport={'width':390,'height':844});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto('http://127.0.0.1:'+str(server.server_port));page.locator('#login-form [name=username]').fill('owner');page.locator('#login-form [name=password]').fill('83000011');page.locator('#login-form button').click();page.wait_for_selector('#workspace:not([hidden])');page.locator('nav [href="#weights"]').click()
   section=page.locator('#weighing-import');section.locator('summary').click();section.locator('input[type=file]').set_input_files(path);section.locator('#weighing-import-check').click();page.wait_for_function('()=>document.querySelectorAll(".weighing-import-row").length===3');assert '選擇每筆資料的批次' in section.locator('#weighing-import-status').inner_text()
   assert len(store.snapshot()['weights'])==2
   section.locator('.weighing-import-row').nth(2).locator('select').select_option(batches[2]['id']);section.locator('#weighing-import-check').click();page.wait_for_selector('#weighing-import-save:not([hidden])');assert '已有秤重' in section.locator('.weighing-import-row').nth(1).inner_text();assert '2 可登記' in section.locator('#weighing-import-status').inner_text()
   section.locator('#weighing-import-save').click();page.wait_for_function('()=>document.querySelector("#weighing-import-status").textContent.includes("已儲存 2 筆")');records=store.snapshot()['weights'];assert len(records)==6 and sum(len(r['individual_kg']) for r in records)==12
   assert len([r for r in records if r['batch_id']==batches[1]['id']])==2
   assert all(r['age_days']==154 and r['date']=='2026-11-14' for r in records)
   section.locator('input[type=file]').set_input_files([]);section.locator('input[type=file]').set_input_files(path);section.locator('#weighing-import-check').click();section.locator('.weighing-import-row').nth(2).locator('select').select_option(batches[2]['id']);section.locator('#weighing-import-check').click();page.wait_for_function('()=>document.querySelector("#weighing-import-status").textContent==="沒有可登記的資料。"');assert len(store.snapshot()['weights'])==6
   book=Workbook();sheet=book.active;sheet.title='5(22)';sheet['A2']='豬隻秤重表';sheet['G3']=datetime(2026,11,15);sheet['C4']='JD-5';sheet['K4']='5棟';sheet['A8']='豬隻周齡:16週';sheet['C8']='頭部';sheet['D8']='2A';sheet['E8']=70;sheet['F8']=80
   xlsx=Path(tmp)/'weighings.xlsx';book.save(xlsx);section.locator('input[type=file]').set_input_files(xlsx);section.locator('#weighing-import-check').click();page.wait_for_selector('#weighing-import-save:not([hidden])');row=section.locator('.weighing-import-row');assert '週齡不同' in row.inner_text() and '日期填在另一欄' in row.inner_text();assert row.locator('select').nth(1).input_value()=='154';section.locator('#weighing-import-save').click();page.wait_for_function('()=>document.querySelector("#weighing-import-status").textContent.includes("已儲存 1 筆")');records=store.snapshot()['weights'];assert len(records)==7 and records[-1]['individual_kg']==[70,80] and records[-1]['age_days']==154 and records[-1]['date']=='2026-11-15'
   page.locator('#logout').click();page.wait_for_selector('#login-view:not([hidden])');page.locator('#login-form [name=username]').fill('reader');page.locator('#login-form [name=password]').fill('83000012');page.locator('#login-form button').click();page.wait_for_selector('#workspace:not([hidden])');page.locator('nav [href="#weights"]').click();section=page.locator('#weighing-import');
   if not section.evaluate('(e)=>e.open'):section.locator('summary').click()
   section.locator('input[type=file]').set_input_files(path);section.locator('#weighing-import-check').click();assert '沒有登記權限' in section.locator('#weighing-import-status').inner_text();assert len(store.snapshot()['weights'])==7
   assert not errors,errors
   browser.close()
 finally:server.shutdown();server.server_close()
print('PASS import checks batch mapping, skips existing dates, saves once and retains all individual weights')
