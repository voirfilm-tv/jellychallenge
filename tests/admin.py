from lab import *
from playwright.sync_api import sync_playwright
l=Lab()
try:
 l.install();print(l.start());l.init()
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv('CHROME') or shutil.which('chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  page=browser.new_page(locale='fr-FR',viewport={'width':1366,'height':820})
  page.set_default_timeout(16000)
  try:
   page.goto(l.url+'/web/index.html',wait_until='domcontentloaded')
   page.wait_for_function('!!window.ApiClient?.authenticateUserByName')
   page.evaluate('pw => window.ApiClient.authenticateUserByName("Administrator",pw).then(()=>true)',l.password)
   page.wait_for_timeout(1200)
   page.goto(l.url+'/web/index.html#/configurationpage?name=JellyfinFamily')
   page.reload(wait_until='domcontentloaded')
   page.locator('#jfOptions [name=Enabled]').check()
   page.locator('#jfOptions [name=Children]').check()
   page.locator('#jfOptions button').click()
   page.wait_for_timeout(2000)
   print(page.locator('#jfResult').inner_text(),page.locator('#jfStats').inner_text())
   cfg=l.call('/Plugins/'+GUID+'/Configuration',l.admin,device='admin')
   assert cfg['Enabled'] and cfg['Children']
   print('Admin UI saved')
  except Exception:
   print(page.evaluate('() => [location.hash.split("?")[0],document.body.innerText.slice(0,400)]'))
   raise
  finally:browser.close()
 a=l.login('Camille')
 k=l.call('/Family/Profiles',a,dict(Action='add',Name='Flo',Age=6,Pin=l.pin,Password=l.password))
 child=l.call('/Family/Profiles',a,dict(Action='switch',Id=k['Id']))
 owner=child['User']['Name'].split('_')[1]
 l.call('/Family/Pause/'+owner+'/true',l.admin,{},device='admin')
 l.call('/Users/Me',child,expect=[401,403])
 print('OK revoked via pause')
 l.call('/Family/Pause/'+owner+'/false',l.admin,{},device='admin')
 l.call('/Family/Me',l.login('Camille'))
 print('OK resumed')
finally:l.stop()
