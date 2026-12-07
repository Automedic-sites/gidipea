# THEMES-01: writes public/gidipea-logo.svg + gidipea-logo-t1|t2|t3.svg from tools/logo/logo_path.txt (made by trace.py)
import os
HERE = os.path.dirname(os.path.abspath(__file__))
D=open(os.path.join(HERE, 'logo_path.txt')).read()
VB='26 18 1126 472'
out=os.path.join(HERE, '..', '..', 'public') + '/'
head='<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s" width="1126" height="472" role="img" aria-label="Gidipea">\n<title>Gidipea</title>\n'%VB
note='<!-- Gidipea script wordmark, vector redraw (THEMES-01, 2026-12-06): traced from gidipea-script-logo.png (that file is unchanged). %s -->\n'
V={
 't1':('Theme 1 Garage: flat Go Mango.', '<path fill="#E85920" fill-rule="evenodd" d="%s"/>'%D),
 't2':('Theme 2 Steel: paper-white letters with a Go Mango offset shadow (sign-painter style).',
       '<path fill="#E85920" fill-rule="evenodd" transform="translate(7 7)" d="%s"/><path fill="#F6F3EE" fill-rule="evenodd" d="%s"/>'%(D,D)),
 't3':('Theme 3 Field: Go Mango gradient with a fine dark keyline.',
       '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8A4C"/><stop offset=".55" stop-color="#E85920"/><stop offset="1" stop-color="#C2410C"/></linearGradient></defs><path fill="url(#g)" fill-rule="evenodd" stroke="#0B1F18" stroke-width="3" paint-order="stroke" d="%s"/>'%D),
}
for k,(n,body) in V.items():
  open(out+'gidipea-logo-%s.svg'%k,'w').write(head+note%n+body+'\n</svg>\n')
open(out+'gidipea-logo.svg','w').write(head+note%'Master: flat Go Mango (same as theme 1).'+V['t1'][1]+'\n</svg>\n')
