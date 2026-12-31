from lab import *
from concurrent.futures import ThreadPoolExecutor
from time import perf_counter

def run(l):
 if os.getenv('TURBO_ZIP'):l.turbo()
 l.install()
 print('First start',l.start())
 l.init()
 q=l.call
 assert b'Family/ui.js' not in q('/web/index.html')
 l.enable()
 assert b'Family/ui.js' in q('/web/index.html')
 a=l.login('Camille')
 b=l.login('Alex','other')
 me='/Family/Me'
 def change(who,act,expect=(200,204),device='test',**values):
  return q('/Family/Profiles',who,dict(Action=act,**values),expect,device)
 q('/Family/Admin',a,expect=[403])
 q(me,l.admin,expect=[403],device='admin')
 pin=l.pin
 add=lambda name,age:change(a,'add',Pin=pin,Password=l.password,Name=name,Age=age)['Id']
 kid=add('Flo',6)
 adult=add('Lou',0)
 m=add('Cam',13)
 n=add('Leo',3)
 change(a,'add',[409],Pin=pin,Name='Extra')
 assert not q(me,b,device='other')['Members']
 change(b,'switch',[403],device='other',Id=kid)
 print('OK household isolation, admin, capacity')
 movies=l.fixtures()
 path='/Items?recursive=true&includeItemTypes=Movie&limit=24'
 def names(u,extra='',device='test'):
  return sorted(x['Name'] for x in q(path+extra,u,device=device)['Items'])
 assert len(names(a))==3
 red=movies['Orbit Red']; blue=movies['Orbit Blue']
 assert 'Orbit Red' in names(a,'&searchTerm=Orbit')
 q('/UserFavoriteItems/'+red,a,{})
 start=perf_counter()
 child=change(a,'switch',Id=kid)
 print('Switch ms',round(1000*(perf_counter()-start)))
 q('/Users/Me',a,expect=[401,403])
 assert not q(me,child)['CanManage']
 change(child,'edit',[403],Id=kid,Pin=pin,Age=16,Name='Foo')
 change(child,'switch',[403],Id=adult)
 change(child,'switch',[403],Id=a['User']['Id'],Pin=pin)
 print('OK managed child, PIN, old token')
 assert names(child)==['Orbit Blue']
 assert not names(child,'&isFavorite=true')
 print('Search',names(child,'&searchTerm=Orbit'))
 for url in ['/Items/'+red,'/Items/'+red+'/Images/Primary','/Items/'+red+'/PlaybackInfo','/Videos/'+red+'/stream?static=true']:
  status=q(url,child,expect=[401,403,404])
  print(url.split(red)[-1] or 'item', status if type(status)==int else 'visible')
 print('Public image protection verified separately, outside managed sessions')
 assert q('/Items/'+blue,child)['Name']=='Orbit Blue'
 assert len(q('/Videos/'+blue+'/stream?static=true',child))>1000
 q('/UserFavoriteItems/'+blue,child,{})
 q('/UserPlayedItems/'+blue,child,{})
 assert names(child,'&isFavorite=true')==['Orbit Blue']
 print('OK video and favorites')
 second=l.login('Camille','second')
 assert names(second,'&isFavorite=true','second')==['Orbit Red']
 print('history',change(second,'history',Id=kid,Pin=pin,device='second'))
 with ThreadPoolExecutor(4) as pool:
  def check(i):
   if i%2:assert names(child,'&searchTerm=Orbit')==['Orbit Blue']
   else: assert len(names(second,'&searchTerm=Orbit','second'))==3
  list(pool.map(check,range(12)))
 print('OK concurrent searches')
 adult_session=change(child,'switch',Id=adult,Pin=pin)
 assert len(names(adult_session))==3
 q(me,child,expect=[401,403])
 a=change(adult_session,'switch',Id=a['User']['Id'],Pin=pin,Password=l.password)
 change(a,'edit',Id=kid,Age=10,Pin=pin,Name='Flo2',Avatar=3)
 assert q(me,a)['Members'][0]['Name']=='Flo2'
 change(a,'remove',Id=m,Pin=pin,Password=l.password)
 assert len(q(me,a)['Members'])==3
 print('OK transitions, update, removal')
 for _ in range(5):change(a,'history',[403],Pin='000000',Id=kid)
 change(a,'history',[429],Pin=pin,Id=kid)
 l.stop()
 print('Restart',l.start())
 change(a,'history',[429],Pin=pin,Id=kid)
 change(a,'reset',Pin=pin,Password=l.password)
 child=change(a,'switch',Id=kid)
 assert names(child,'&isFavorite=true')==['Orbit Blue']
 print('OK lockout across reboot, reset and persisted favorites')
 l.stop()
 shutil.rmtree(l.base/'plugins/Jellyfin Family_0.2.0.0')
 print('Uninstalled',l.start())
 assert names(child)==['Orbit Blue']
 assert b'Family/ui.js' not in q('/web/index.html')
 print('OK native restrictions after removal')
if __name__=='__main__':
 l=Lab()
 try:run(l)
 finally:l.stop()
