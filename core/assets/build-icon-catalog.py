"""Build a catalog from PPT Master's licensed Tabler/Phosphor assets.
Usage: python3 core/assets/build-icon-catalog.py /path/to/templates/icons
"""
import sys,json,re,html,xml.etree.ElementTree as ET
from pathlib import Path
root=Path(sys.argv[1]);catalog={}
allowed_tags={'svg','g','path','circle','rect','ellipse','line','polyline','polygon'}
allowed_attrs={'d','cx','cy','r','x','y','x1','x2','y1','y2','width','height','rx','ry','points','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','opacity','fill-opacity','stroke-opacity','fill-rule','clip-rule','transform'}
def emit(e):
 tag=e.tag.split('}')[-1]
 if tag not in allowed_tags: raise ValueError(tag)
 attrs={k:v for k,v in e.attrib.items() if k in allowed_attrs}
 if any(re.search(r'url\(|javascript:|https?:|[<>]',v) for v in attrs.values()): raise ValueError(attrs)
 pairs=''.join(' '+k+'="'+html.escape(v,quote=True)+'"' for k,v in attrs.items())
 return '<'+tag+pairs+'>'+''.join(emit(c) for c in e)+'</'+tag+'>' if len(e) else '<'+tag+pairs+'/>'
for library in ('tabler-outline','tabler-filled','phosphor-duotone'):
 for file in sorted((root/library).glob('*.svg')):
  text=file.read_text();svg=ET.fromstring(text)
  if file.stem.startswith('brand-') or file.stem.endswith('-logo'):continue
  category=re.search(r'category:\s*([^\n]+)',text);tags=re.search(r'tags:\s*\[([^\]]+)\]',text)
  attrs=''.join(' '+k+'="'+html.escape(v,quote=True)+'"' for k,v in svg.attrib.items() if k in allowed_attrs and k not in ('width','height'))
  catalog[library+'/'+file.stem]=[category.group(1).strip() if category else 'General',tags.group(1).replace('"','').replace("'",'') if tags else file.stem.replace('-',' '),svg.attrib.get('viewBox','0 0 24 24'),attrs,''.join(emit(c) for c in svg)]
output=Path(__file__).parent/'icon-data.js'
metadata={key:value[:2] for key,value in catalog.items()}
Path(__file__).with_name('icon-index.js').write_text('export default '+json.dumps(metadata,ensure_ascii=False,separators=(',',':'))+';\n')
catalog={key:value[2:] for key,value in catalog.items()}
output.write_text('// Generated from PPT Master icon assets. Tabler and Phosphor MIT notices are adjacent.\nexport default '+json.dumps(catalog,ensure_ascii=False,separators=(',',':'))+';\n')
print(len(catalog),'icons;',output.stat().st_size,'bytes')
