"""Small series fixture, with allowed and restricted siblings."""
from lab import *
l=Lab()
try:
 l.install()
 if os.getenv('TURBO_ZIP'):l.turbo()
 print('Start',l.start());l.init();l.enable()
 p=l.base/'series';folder=p/'Quiet Orbit'/'Season 01';folder.mkdir(parents=True)
 (folder.parent/'tvshow.nfo').write_text('<tvshow><title>Quiet Orbit</title><mpaa>G</mpaa></tvshow>')
 for index,rating in [(1,'G'),(2,'R'),(3,'')]:
  f=folder/f'Quiet Orbit S01E0{index}.mp4'
  subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=blue:s=320x240:d=2','-c:v','libx264',f],check=True)
  f.with_suffix('.nfo').write_text(f'<episodedetails><title>Moon {index}</title><episode>{index}</episode><season>1</season><mpaa>{rating}</mpaa></episodedetails>')
 options={'EnableRealtimeMonitor':False,'EnableInternetProviders':False,'EnableChapterImageExtraction':False,'TypeOptions':[dict(Type=t,MetadataFetchers=[],ImageFetchers=[]) for t in ['Episode','Season','Series']]}
 l.call('/Library/VirtualFolders?'+urllib.parse.urlencode(dict(name='Shows',paths=str(p),collectionType='tvshows',refreshLibrary='true')),l.admin,{'LibraryOptions':options},device='admin')
 a=l.login('Camille')
 path='/Items?recursive=true&includeItemTypes=Episode,Season,Series&limit=12'
 for _ in range(80):
  items=l.call(path,a)['Items']
  if len(items)>=5 and all(any(x['Name']=='Moon '+str(i) for x in items) for i in [1,2,3]):break
  time.sleep(.5)
 def summary(items):return [(x['Name'],x.get('OfficialRating')) for x in items]
 print('Parent',summary(items))
 red=next(x for x in items if x.get('OfficialRating')=='R')
 kid=l.call('/Family/Profiles',a,dict(Action='add',Name='Flo',Age=6,Pin=l.pin,Password=l.password))
 k=l.call('/Family/Profiles',a,dict(Action='switch',Id=kid['Id']))
 children=l.call(path,k)['Items']
 print('Child',summary(children))
 assert red['Id'] not in {i['Id'] for i in children}
 series=next(x for x in items if x['Type']=='Series')
 seasons=l.call('/Shows/'+series['Id']+'/Seasons',k)['Items']
 episodes=l.call('/Shows/'+series['Id']+'/Episodes',k)['Items']
 print('Seasons',summary(seasons),'episodes',summary(episodes))
 assert red['Id'] not in {i['Id'] for i in episodes}
 l.call('/Items/'+red['Id'],k,expect=[403,404])
 l.call('/Videos/'+red['Id']+'/stream?static=true',k,expect=[403,404])
 grey=next(x for x in items if x['Name']=='Moon 3')
 assert [i['Name'] for i in episodes]==['Moon 1']
 assert grey['Id'] not in {i['Id'] for i in children}
 l.call('/Videos/'+grey['Id']+'/stream?static=true',k,expect=[403,404])
 assert len(l.call('/Videos/'+episodes[0]['Id']+'/stream?static=true',k))>1000
 print('OK restricted and unrated episodes, allowed playback')
finally:l.stop()
