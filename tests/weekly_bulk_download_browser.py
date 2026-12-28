"""Bulk PNG export keeps active cohorts together and never changes farm records."""
import io,sys,tempfile,threading,uuid,zipfile
from urllib.parse import parse_qs,urlsplit
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from app.store import Store
from app.server import Server
from PIL import Image
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as tmp:
 store=Store(Path(tmp)/'db');owner=store.create_user('owner','83000011')
 def add(kind,**body):return store.mutate(owner,kind,body,str(uuid.uuid4()))
 barns=[add('barns',name=f'{n}棟') for n in (1,2,3,4)]
 batches=[add('batches',name=name,barn_id=barns[i]['id'],entry_date='2026-07-17',entry_count=100,entry_age_days=71,status=status) for i,(name,status) in enumerate([('批次甲','active'),('批次甲','active'),('批次乙','active'),('歷史批次','ended')])]
 add('movements',batch_id=batches[0]['id'],date='2026-08-01',type='death',quantity=2)
 before=store.export_backup()['records'];server=Server(('127.0.0.1',0),store);threading.Thread(target=server.serve_forever,daemon=True).start()
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page(viewport={'width':390,'height':844},timezone_id='Asia/Taipei',accept_downloads=True);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(f'http://127.0.0.1:{server.server_port}');page.fill('#login-form [name=username]','owner');page.fill('#login-form [name=password]','83000011');page.click('#login-form button');page.wait_for_selector('#workspace:not([hidden])')
   page.click('nav [href="#stats"]');page.click('#open-weekly-report');page.wait_for_selector('#weekly-report-dialog[open]')
   page.select_option('#weekly-cohort','批次甲|2026-07-17');page.wait_for_selector('#weekly-a4-preview img',timeout=120000)
   with page.expect_download(timeout=120000) as single:page.click('#weekly-image')
   single_data=Path(single.value.path()).read_bytes()
   # Choosing a single barn must not restrict the all-batches action.
   page.select_option('#weekly-barn',barns[0]['id']);page.wait_for_selector('#weekly-a4-preview img',timeout=120000)
   with page.expect_download(timeout=240000) as download:page.click('#weekly-all-images')
   assert download.value.suggested_filename.endswith('.zip')
   with zipfile.ZipFile(download.value.path()) as archive:
    names=archive.namelist();assert set(names)=={'批次甲_1棟-2棟.png','批次乙_3棟.png'},names
    for name in names:
     png=archive.read(name);im=Image.open(io.BytesIO(png));assert im.format=='PNG' and im.width>=4000 and im.height>=6000,(name,im.size)
    assert archive.read('批次甲_1棟-2棟.png')==single_data
   # An emulated iPad and a desktop browser must use the same bundled face,
   # regardless of which system fonts either device would otherwise expose.
   measure='''async () => {const text='肉豬紀錄表 飼料量 5棟 王曉華';await loadWeeklyFonts({text});const c=document.createElement('canvas').getContext('2d');c.font='700 18px "PigRecordSans", "PigRecordSerif", serif';return {width:c.measureText(text).width,loaded:['PigRecordSans','PigRecordSerif'].every(name=>[...document.fonts].some(f=>f.family===name&&f.weight==='700'&&f.status==='loaded'))}}'''
   baseline=page.evaluate(measure);ipad=browser.new_page(user_agent='Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1');ipad.goto(f'http://127.0.0.1:{server.server_port}');other=ipad.evaluate(measure)
   assert baseline['loaded'] and other['loaded'] and abs(baseline['width']-other['width'])<0.01,(baseline,other);ipad.close()
   downloads=[];page.on('download',lambda d:downloads.append(d))
   def fail_one(route):
    if parse_qs(urlsplit(route.request.url).query).get('cohort',[''])[0]=='批次乙|2026-07-17':route.fulfill(status=503,content_type='application/json',body='{"error":"unavailable"}')
    else:route.continue_()
   page.route('**/api/weekly-report?*',fail_one);page.click('#weekly-all-images');page.wait_for_function('()=>document.querySelector("#weekly-all-status").textContent.includes("下載未完成")',timeout=120000)
   assert '批次乙' in page.locator('#weekly-all-status').inner_text();assert not downloads;page.unroute('**/api/weekly-report?*',fail_one)
   assert store.export_backup()['records']==before;assert not errors,errors
   browser.close()
 finally:server.shutdown();server.server_close()
print('PASS active cohort ZIP has one high-resolution first-page PNG per group, excludes ended batches, and preserves records')
