"""Install via the 12.4 catalog API. Loopback mirror by default, public channel with PUBLIC=1."""
from lab import *
import http.server, threading, hashlib
catalog=json.loads((ROOT/'manifest.json').read_text())
assert len(catalog)==1 and catalog[0]['guid']==GUID
version=catalog[0]['versions'][0]
art=ROOT/'family-catalog-v2.jpg'
assert catalog[0]['imageUrl'].endswith('/'+art.name)
archive=ROOT/version['sourceUrl'].split('/')[-1]
assert hashlib.md5(archive.read_bytes(),usedforsecurity=False).hexdigest().upper()==version['checksum']
previous=next(v for v in catalog[0]['versions'] if v['version']=='0.1.0.0')
old=ROOT/previous['sourceUrl'].split('/')[-1]
class Mirror(http.server.BaseHTTPRequestHandler):
 def do_GET(self):
  if self.path=='/manifest.json':body=json.dumps(catalog).encode()
  elif self.path=='/'+art.name:body=art.read_bytes()
  elif self.path=='/'+old.name:body=old.read_bytes()
  elif self.path=='/'+archive.name:body=archive.read_bytes()
  else:self.send_error(404);return
  self.send_response(200)
  self.send_header('Content-Type','application/json' if self.path.endswith('json') else 'image/jpeg' if self.path.endswith('.jpg') else 'application/zip')
  self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
server=None
if os.getenv('PUBLIC')=='1':
 url=version['sourceUrl'].rsplit('/',1)[0]+'/manifest.json'
else:
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Mirror)
 threading.Thread(target=server.serve_forever,daemon=True).start()
 prefix='http://127.0.0.1:'+str(server.server_port)+'/'
 catalog[0]['imageUrl']=prefix+art.name
 url=prefix+'manifest.json';version['sourceUrl']=prefix+archive.name
 previous['sourceUrl']=prefix+old.name
upgrade=os.getenv('UPGRADE')=='1'
l=Lab()
try:
 print('Startup',l.start());l.init()
 def admin(path,body=None):return l.call(path,l.admin,body,device='admin')
 if upgrade:
  admin('/Repositories',[{'Name':'Family','Enabled':True,'Url':url}])
  admin('/Packages/Installed/Jellyfin%20Family?assemblyGuid='+GUID+'&version=0.1.0.0',{})
  admin('/Repositories',[])
  l.stop();print('Old release',l.start())
  assert admin('/Family/Admin')['Version']=='0.1.0.0'
  l.enable()
  owner=l.login('Camille')
  k=l.call('/Family/Profiles',owner,dict(Action='add',Name='Flo',Age=6,Pin=l.pin,Password=l.password))
 admin('/Repositories',[{'Name':'Family','Enabled':True,'Url':url}])
 pkgs=admin('/Packages')
 assert any(p['guid'].replace('-','')==GUID.replace('-','') and p['name']=='Jellyfin Family' for p in pkgs),pkgs
 assert next(p for p in pkgs if p['name']=='Jellyfin Family')['imageUrl']==catalog[0]['imageUrl']
 print('Detected',url)
 if upgrade:
  task=next(t for t in admin('/ScheduledTasks') if 'plugin' in t['Key'].lower() and 'update' in t['Key'].lower())
  def wait_idle():
   for _ in range(90):
    if admin('/ScheduledTasks/'+task['Id'])['State']=='Idle':return
    time.sleep(1)
   raise TimeoutError(task['Key'])
  wait_idle()
  admin('/ScheduledTasks/Running/'+task['Id'],{})
  time.sleep(1)
  wait_idle()
 else:admin('/Packages/Installed/Jellyfin%20Family?assemblyGuid='+GUID,{})
 path=next((l.base/'plugins').glob('*'+version['version']+'/Jellyfin.Plugin.Family.dll'))
 assert (path.parent/art.name).read_bytes()==art.read_bytes()
 with zipfile.ZipFile(archive) as z:assert path.read_bytes()==z.read(path.name)
 l.stop();print('Restart',l.start())
 assert admin('/Family/Admin')['Version']==version['version']
 if upgrade:
  assert admin('/Plugins/'+GUID+'/Configuration')['Enabled']
  member=l.call('/Family/Me',owner)['Members'][0]
  assert member['Id']==k['Id'] and member['Name']=='Flo' and member['Age']==6
  child=l.call('/Family/Profiles',owner,dict(Action='switch',Id=k['Id']))
  l.call('/Family/Profiles',child,dict(Action='switch',Id=owner['User']['Id'],Password=l.password,Pin=l.pin))
  print('Upgrade OK, profile and PIN retained')
 else:
  assert not admin('/Plugins/'+GUID+'/Configuration')['Enabled']
  l.enable()
 assert b'Family/ui.js' in l.call('/web/index.html')
 assert b'jfOptions' in l.call('/web/ConfigurationPage?name=JellyfinFamily',l.admin,device='admin')
 print('OK catalog, binary match, dashboard, web injection')
finally:
 l.stop()
 if server:server.shutdown()
