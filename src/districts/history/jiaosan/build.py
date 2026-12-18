# SPDX-License-Identifier: GPL-3.0-only
import os
HERE=os.path.dirname(os.path.abspath(__file__))
for part in ['_head.py','_b1.py','_umbrella.py','_b2.py','_garden.py','_details.py','_seating.py','_lobby.py','_site.py','_levels.py','_courts.py','_v13.py','_b3.py']:
    f=os.path.join(HERE,part)
    with open(f,encoding='utf-8-sig') as src:
        exec(compile(src.read(),f,'exec'),globals())
