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
class Mirror(http.server.BaseHTTPRequestHandler):
 def do_GET(self):
  if self.path=='/manifest.json':body=json.dumps(catalog).encode()
  elif self.path=='/'+art.name:body=art.read_bytes()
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
l=Lab()
try:
 print('Startup',l.start());l.init()
 def admin(path,body=None):return l.call(path,l.admin,body,device='admin')
 admin('/Repositories',[{'Name':'Family','Enabled':True,'Url':url}])
 pkgs=admin('/Packages')
 assert any(p['guid'].replace('-','')==GUID.replace('-','') and p['name']=='Jellyfin Family' for p in pkgs),pkgs
 assert next(p for p in pkgs if p['name']=='Jellyfin Family')['imageUrl']==catalog[0]['imageUrl']
 print('Detected',url)
 admin('/Packages/Installed/Jellyfin%20Family?assemblyGuid='+GUID,{})
 path=next((l.base/'plugins').rglob('Jellyfin.Plugin.Family.dll'))
 assert (path.parent/art.name).read_bytes()==art.read_bytes()
 with zipfile.ZipFile(archive) as z:assert path.read_bytes()==z.read(path.name)
 l.stop();print('Restart',l.start())
 assert admin('/Family/Admin')['Version']==version['version']
 assert not admin('/Plugins/'+GUID+'/Configuration')['Enabled']
 l.enable()
 assert b'Family/ui.js' in l.call('/web/index.html')
 assert b'jfOptions' in l.call('/web/ConfigurationPage?name=JellyfinFamily',l.admin,device='admin')
 print('OK catalog, binary match, dashboard, web injection')
finally:
 l.stop()
 if server:server.shutdown()
