from lab import *
l=Lab()
try:
 l.install()
 if os.getenv('TURBO_ZIP'):l.turbo()
 print(l.start());l.init();l.enable()
 p=l.base/'movies'
 subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=blue:s=320x240:r=2:d=480','-c:v','libx264',p/'Blue.mp4'],check=True)
 (p/'Blue.nfo').write_text('<movie><title>Blue</title><mpaa>G</mpaa></movie>')
 options={'EnableRealtimeMonitor':False,'EnableInternetProviders':False,'EnableChapterImageExtraction':False,'TypeOptions':[dict(Type='Movie',MetadataFetchers=[],ImageFetchers=[])]}
 l.call('/Library/VirtualFolders?'+urllib.parse.urlencode(dict(name='Movies',paths=str(p),collectionType='movies',refreshLibrary='true')),l.admin,{'LibraryOptions':options},device='admin')
 a=l.login('Camille')
 k=l.call('/Family/Profiles',a,dict(Action='add',Name='Flo',Age=6,Pin=l.pin,Password=l.password))
 child=l.call('/Family/Profiles',a,dict(Action='switch',Id=k['Id']))
 for _ in range(60):
  films=l.call('/Items?recursive=true&includeItemTypes=Movie',child)['Items']
  if films and films[0].get('RunTimeTicks'):break
  time.sleep(.6)
 movie=films[0];print(movie['Name'],movie['RunTimeTicks'])
 info=dict(ItemId=movie['Id'],PositionTicks=0,PlayMethod='DirectPlay',CanSeek=True,IsPaused=False)
 l.call('/Sessions/Playing',child,info)
 l.call('/Sessions/Playing/Stopped',child,dict(info,PositionTicks=1200000000))
 time.sleep(2)
 pos=lambda u:l.call('/Items/'+movie['Id'],u)['UserData']['PlaybackPositionTicks']
 print('child',pos(child));assert pos(child)==1200000000
 a=l.call('/Family/Profiles',child,dict(Action='switch',Id=a['User']['Id'],Password=l.password,Pin=l.pin))
 print('owner',pos(a));assert pos(a)==0
 settings=l.call('/Plugins/'+GUID+'/Configuration',l.admin,device='admin');settings.update(Web=False,Kids=False)
 l.call('/Plugins/'+GUID+'/Configuration',l.admin,settings,device='admin')
 assert b'Family/ui.js' not in l.call('/web/index.html')
 child=l.call('/Family/Profiles',a,dict(Action='switch',Id=k['Id']))
 assert pos(child)==1200000000
 assert not l.call('/Family/Me',child)['Kids']
 print('resume with UI disabled OK')
finally:l.stop()
