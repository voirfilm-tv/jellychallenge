"""Private temporary Debian lab. Always binds loopback and uses disposable data."""
import json, os, pathlib, secrets, shutil, socket, subprocess, tempfile, time, urllib.error, urllib.request, urllib.parse, zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
GUID='18a34374-8495-4669-9f95-070948fd9088'
class Lab:
 def __init__(self):
  self.tmp=tempfile.TemporaryDirectory()
  self.base=p=Path(self.tmp.name)
  for d in ['plugins','config','logs','cache','home','movies']: (p/d).mkdir()
  self.password=secrets.token_hex(16)
  self.pin=str(100000+secrets.randbelow(900000))
  self.process=None
  with socket.socket() as sock:
   sock.bind(('127.0.0.1',0))
   self.port=sock.getsockname()[1]
  self.url=f'http://127.0.0.1:{self.port}/jellyfin'
  (p/'config/network.xml').write_text(f"""<NetworkConfiguration><BaseUrl>/jellyfin</BaseUrl><InternalHttpPort>{self.port}</InternalHttpPort><PublicHttpPort>{self.port}</PublicHttpPort><EnableIPv4>true</EnableIPv4><EnableIPv6>false</EnableIPv6><EnableRemoteAccess>false</EnableRemoteAccess><LocalNetworkAddresses><string>127.0.0.1</string></LocalNetworkAddresses><AutoDiscovery>false</AutoDiscovery></NetworkConfiguration>""")
  self.http=urllib.request.build_opener(urllib.request.ProxyHandler({}))
 def install(self):
  d=self.base/'plugins/Jellyfin Family_0.2.0.0'
  d.mkdir(exist_ok=True)
  shutil.copy(ROOT/'src/bin/Release/net10.0/Jellyfin.Plugin.Family.dll',d)
 def turbo(self):
  d=self.base/'plugins/Jellyfin Turbo_4.0.0.0'
  d.mkdir(exist_ok=True)
  with zipfile.ZipFile(os.environ['TURBO_ZIP']) as z:
   (d/'Jellyfin.Plugin.Turbo.dll').write_bytes(z.read('Jellyfin.Plugin.Turbo.dll'))
 def start(self):
  p=self.base
  start=time.monotonic()
  self.process=subprocess.Popen([str(Path(os.environ['JELLYFIN_DIR'])/'jellyfin'),'--nonetchange','--datadir',p,'--configdir',p/'config','--cachedir',p/'cache','--logdir',p/'logs','--webdir',os.environ['WEB_DIR'],'--ffmpeg',shutil.which('ffmpeg')],env=dict(os.environ,HOME=str(p/'home'),DOTNET_PROCESSOR_COUNT='2'),stdout=open(p/'log','wb'),stderr=subprocess.STDOUT)
  for _ in range(600):
   if self.process.poll()!=None: break
   try:
    info=self.call('/System/Info/Public')
    if info['Version']=='12.4.0':return round(time.monotonic()-start,3)
   except Exception: pass
   time.sleep(.1)
  raise RuntimeError('startup failed')
 def stop(self):
  if self.process and self.process.poll()==None:
   self.process.terminate()
   self.process.wait(30)
 def call(self,path,session=None,body=None,expect=(200,204),device='test',method=None):
  auth=f'MediaBrowser Client="FamilyLab", Device="Lab", DeviceId="{device}", Version="1.0"'
  if session:auth+=', Token="'+session['AccessToken']+'"'
  req=urllib.request.Request(self.url+path,json.dumps(body).encode() if body is not None else None,headers={'Content-Type':'application/json','Authorization':auth},method=method)
  try:
   with self.http.open(req,timeout=30) as r:code=r.status; data=r.read(); mime=r.headers.get('Content-Type','')
  except urllib.error.HTTPError as e:code=e.code;data=e.read();mime=''
  if code not in expect: raise AssertionError((path,code,data[:180] if code>=400 else 'unexpected success'))
  if code>=400:return code
  return json.loads(data) if data and 'json' in mime else data
 def login(self,name,device='test'):
  return self.call('/Users/AuthenticateByName',body=dict(Username=name,Pw=self.password),device=device)
 def init(self):
  self.call('/Startup/User')
  self.call('/Startup/User',body=dict(Name='Administrator',Password=self.password))
  self.call('/Startup/Complete',body={})
  self.admin=self.login('Administrator','admin')
  for name in ['Camille','Alex']:
   self.call('/Users/New',self.admin,dict(Name=name,Password=self.password),device='admin')
 def enable(self):
  self.call('/Plugins/'+GUID+'/Configuration',self.admin,dict(Enabled=True,Children=True,Kids=True,SelfService=True,Limit=5,Web=True),device='admin')
  print(self.call('/Family/Admin',self.admin,device='admin'))
 def fixtures(self):
  p=self.base/'movies'
  subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=blue:s=320x240:d=11','-c:v','libx264',p/'clip.mp4'],check=True)
  for title,rating in [('Orbit Blue','G'),('Orbit Red','R'),('Orbit Grey','')]:
   f=p/title;f.mkdir()
   shutil.copy(p/'clip.mp4',f/(title+'.mp4'))
   (f/'movie.nfo').write_text(f'<movie><title>{title}</title><mpaa>{rating}</mpaa><genre>Adventure</genre><genre>Family</genre><genre>Animation</genre></movie>')
   subprocess.run(['ffmpeg','-loglevel','error','-i',p/'clip.mp4','-frames:v','1',f/'poster.jpg'],check=True)
  (p/'clip.mp4').unlink()
  options={'EnableRealtimeMonitor':False,'EnableInternetProviders':False,'EnableChapterImageExtraction':False,'TypeOptions':[dict(Type='Movie',MetadataFetchers=[],ImageFetchers=[])]}
  self.call('/Library/VirtualFolders?'+urllib.parse.urlencode(dict(name='Movies',paths=str(p),collectionType='movies',refreshLibrary='false')),self.admin,{'LibraryOptions':options},device='admin')
  self.call('/Library/Refresh',self.admin,{},device='admin')
  for _ in range(60):
   movies=self.call('/Items?recursive=true&includeItemTypes=Movie',self.admin,device='admin')['Items']
   if len(movies)==3 and sum(bool(x.get('OfficialRating')) for x in movies)==2: break
   time.sleep(.5)
  print([(x['Name'],x.get('OfficialRating')) for x in movies])
  return {x['Name']:x['Id'] for x in movies}
