"""Generate the test channel. Build only against the verified 12.4 server."""
import hashlib, json, os, pathlib, re, subprocess, zipfile
from pathlib import Path
os.chdir(Path(__file__).resolve().parent)
def run(*cmd,**opts):
 subprocess.run(cmd,check=True,**opts)
version='0.2.0.0'
name='Jellyfin-Family-'+version+'.zip'
url='https://raw.githubusercontent.com/voirfilm-tv/jellychallenge/refs/heads/jellyfin-family/'
guid='18a34374-8495-4669-9f95-070948fd9088'
assert guid in Path('src/Plugin.cs').read_text() and guid in Path('src/Web/admin.html').read_text()
assert '<AssemblyVersion>'+version+'</AssemblyVersion>' in Path('src/Jellyfin.Plugin.Family.csproj').read_text()
run('node','--check','src/Web/ui.js')
run('node','--check',input=re.search('<script>(.*?)</script>',Path('src/Web/admin.html').read_text(),re.S)[1],text=True)
run('dotnet','restore','src')
run('dotnet','build','src','--no-restore','-c','Release')
dll=Path('src/bin/Release/net10.0/Jellyfin.Plugin.Family.dll')
with zipfile.ZipFile(name,'w') as package:
 package.writestr(zipfile.ZipInfo(dll.name),dll.read_bytes(),compress_type=zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(name) as package:
 assert package.namelist()==[dll.name] and package.testzip() is None and package.read(dll.name).startswith(b'MZ')
raw=Path(name).read_bytes()
item=dict(name='Jellyfin Family',guid=guid,category='General',owner='voirfilm-tv',
 imageUrl=url+'family-catalog-v2.jpg',
 overview='Version de test • Profils et espace Kids pour Jellyfin 12.4',
 description='Expérimental. Réservé à une instance de test. Activation administrateur nécessaire. Protection des appareils partagés et affiches publiques incomplète.',
 versions=[dict(version=version,targetAbi='12.4.0.0',timestamp='2026-12-31T12:30:00Z',
 changelog='Sélecteur à chaque connexion web, bouton près de l’avatar, âge de référence et sélection Kids par profil. Redémarrer puis actualiser Jellyfin Web.',
 sourceUrl=url+name,checksum=hashlib.md5(raw,usedforsecurity=False).hexdigest().upper())])
previous=json.loads(Path('manifest.json').read_text())[0]
assert previous['guid']==guid
item['versions'].extend(v for v in previous['versions'] if v['version']!=version)
Path('manifest.json').write_text(json.dumps([item],ensure_ascii=False,indent=2)+'\n')
Path('SHA256SUMS').write_text(hashlib.sha256(raw).hexdigest()+'  '+name+'\n')
print(Path('SHA256SUMS').read_text())
