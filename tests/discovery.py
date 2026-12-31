"""Age-specific home recommendations, distinct from access rights."""
from lab import *
l=Lab()
try:
 l.install()
 if os.getenv('TURBO_ZIP'):l.turbo()
 print('Start',l.start());l.init();l.enable()
 p=l.base/'movies'
 subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=blue:s=320x240:d=2','-c:v','libx264',p/'clip.mp4'],check=True)
 samples=[
  ('Fox Tales','FR-TP',['Famille','Animation','Préscolaire']),
  ('Happy Paws','G',['Family','Animation','Comedy']),
  ('Time Machine','FR-TP',['Famille','Animation']),
  ('War Story','G',['Guerre','Famille','Animation']),
  ('Adult Cartoon','G',['Animation','Horror']),
  ('Young Detectives','PG',['Family','Adventure']),
  ('Science Club','PG-13',['Science Fiction','Teen']),
  ('Late Night','R',['Teen','Music']),
  ('Missing Label','',['Family','Animation']),
  ('Courtroom','G',['Drame']),
  ('Tiny Giants','G',['Nature','Documentary']),
  ('Soundtrack','G',['Music','Teen']),
  ('Twelve','FR-12',['Adventure','Family'])]
 for title,rating,genres in samples:
  f=p/title;f.mkdir()
  shutil.copy(p/'clip.mp4',f/(title+'.mp4'))
  plot='À Londres pendant la Seconde Guerre mondiale.' if title=='Time Machine' else ''
  (f/'movie.nfo').write_text(f'<movie><title>{title}</title><plot>{plot}</plot><mpaa>{rating}</mpaa>'+''.join('<genre>'+g+'</genre>' for g in genres)+'</movie>')
 (p/'clip.mp4').unlink()
 options={'EnableRealtimeMonitor':False,'EnableInternetProviders':False,'EnableChapterImageExtraction':False,'TypeOptions':[dict(Type='Movie',MetadataFetchers=[],ImageFetchers=[])]}
 l.call('/Library/VirtualFolders?'+urllib.parse.urlencode(dict(name='Movies',paths=str(p),collectionType='movies',refreshLibrary='true')),l.admin,{'LibraryOptions':options},device='admin')
 a=l.login('Camille')
 l.call('/Family/Discover',a,expect=[403])
 for _ in range(90):
  movies=l.call('/Items?recursive=true&includeItemTypes=Movie&fields=Genres&limit=30',a)['Items']
  if len(movies)==len(samples) and all(x.get('Genres') for x in movies):break
  time.sleep(.5)
 assert len(movies)==len(samples)
 print('Ratings',[(i['Name'],i.get('OfficialRating')) for i in movies])
 print('Thresholds',l.call('/Family/Me',a)['Thresholds'])
 def change(session,action,**kw):
  return l.call('/Family/Profiles',session,dict(Action=action,**kw))
 def picks(session):
  items=l.call('/Family/Discover',session)['Items']
  titles=[i['Name'] for i in items]
  assert not {'War Story','Courtroom','Adult Cartoon','Late Night','Missing Label'}.intersection(titles)
  assert len(set(titles))==len(titles)
  return titles
 for age in [4,8,11,14,17]:
  if age==4:
   k=change(a,'add',Pin=l.pin,Password=l.password,Age=age,Name='Lou')['Id']
  else:
   change(a,'edit',Id=k,Pin=l.pin,Age=age,Name='Lou')
  child=change(a,'switch',Id=k)
  titles=picks(child)
  print(age,titles)
  if age==4:assert titles[0]=='Fox Tales' and 'Happy Paws' in titles
  if age==8:assert titles[0]=='Happy Paws'
  if age<=8:assert 'Tiny Giants' not in titles and 'Time Machine' not in titles
  if age>=9:assert 'Fox Tales' not in titles
  if age==11:assert 'Time Machine' in titles and 'Young Detectives' in titles and 'Tiny Giants' in titles and 'Twelve' not in titles
  if age<13:assert 'Science Club' not in titles and 'Soundtrack' not in titles
  if age>=14:assert {'Science Club','Soundtrack'}.issubset(titles) and 'Fox Tales' not in titles
  if age==17:
   movie=next(i for i in movies if i['Name']=='Science Club')
   l.call('/UserFavoriteItems/'+movie['Id'],child,{})
   new=l.call('/Family/Discover',child)['Items']
   assert not any(i['Id']==movie['Id'] for i in new)
   assert any(i['Name']=='Soundtrack' and i['Similar'] for i in new)
   l.call('/UserPlayedItems/'+next(i['Id'] for i in movies if i['Name']=='Soundtrack'),child,{})
   assert 'Soundtrack' not in picks(child)
  a=change(child,'switch',Id=a['User']['Id'],Password=l.password,Pin=l.pin)
 print('OK recommendations and age changes')
finally:l.stop()
