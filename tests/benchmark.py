from lab import *
import statistics
l=Lab()
try:
 print('Initialize',l.start());l.init();l.stop()
 rows=[]
 for enabled in (False,True,True,False,False,True):
  if enabled:l.install()
  else:shutil.rmtree(l.base/'plugins/Jellyfin Family_0.2.0.0',ignore_errors=True)
  elapsed=l.start()
  if enabled:l.enable()
  time.sleep(6)
  def sample():
   p=Path('/proc')/str(l.process.pid)
   fields=(p/'stat').read_text().split(') ')[1].split()
   return (int(fields[11])+int(fields[12]))/os.sysconf('SC_CLK_TCK'),int((p/'statm').read_text().split()[1])*os.sysconf('SC_PAGE_SIZE')/2**20
  start,_=sample()
  time.sleep(6)
  end,rss=sample()
  rows.append((enabled,elapsed,round(rss,2),round((end-start)/6*100,2)))
  print('enabled / seconds / RSS MiB / process CPU %',rows[-1])
  l.stop()
 for flag in (False,True):
  print('Medians',flag,[statistics.median(r[i] for r in rows if r[0]==flag) for i in [1,2,3]])
finally:l.stop()
