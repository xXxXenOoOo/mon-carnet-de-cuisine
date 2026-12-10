"""Parcours familial dans Chromium, transport Auth/RPC simulé en mémoire."""
from copy import deepcopy
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
from mobile import Quiet

def run():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=Path(__file__).resolve().parents[1]))
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        ctx=browser.new_context(service_workers='block',viewport={'width':390,'height':844})
        ctx.route('https://**/*',lambda route: route.abort())
        ctx.route('**/famille/config.js',lambda route:route.fulfill(content_type='application/javascript',body=
            "const familyConfig={url:'https://test.supabase.co',publishableKey:'sb_publishable_test'};"))
        remote={'revision':0,'nom':'Famille test','contenu':{}}
        def rpc(route):
            method=route.request.url.split('/')[-1]
            args=route.request.post_data_json or {}
            status=200
            if method.startswith('token?'):
                result={'access_token':'test','user':{'email':'a@example.test'}}
            elif method=='cuisine_foyers':
                result=[{'id':'test','nom':'Famille test','proprietaire':True}]
            elif method=='cuisine_lire':
                result=[remote]
            elif method=='cuisine_enregistrer':
                if args['attendu']!=remote['revision']:
                    status=409
                    result={'code':'40001'}
                else:
                    remote.update(revision=remote['revision']+1,contenu=deepcopy(args['donnees']))
                    result=remote['revision']
            else:
                raise AssertionError(method)
            route.fulfill(status=status,json=result)
        ctx.route('https://test.supabase.co/**',rpc)
        page=ctx.new_page()
        page.goto(url,wait_until='domcontentloaded')
        page.locator('[data-open]').first.wait_for()
        nav=lambda k: page.locator(f'nav [data-view="{k}"]').click()
        nav('family')
        page.locator('[name=email]').fill('a@example.test')
        page.locator('[name=password]').fill('Compte-test-uniquement')
        page.locator('[value=login]').click()
        page.locator('[data-family=open-0]').click()
        page.locator('[data-family=sync]').wait_for()
        nav('house')
        page.locator('[data-form=pantry] input').fill('Paprika familial')
        page.locator('[data-form=pantry] button').click()
        nav('family')
        page.locator('[data-family=sync]').click()
        page.get_by_text('Modifications synchronisées.',exact=True).wait_for()
        assert remote['revision']==1
        remote['contenu']['pantry'].append({'name':'Riz familial','available':True})
        remote['revision']+=1
        nav('house')
        page.locator('[data-form=pantry] input').fill('Huile familiale')
        page.locator('[data-form=pantry] button').click()
        nav('family')
        page.locator('[data-family=sync]').click()
        page.locator('[data-family=resolve]').wait_for()
        assert remote['revision']==2
        page.locator('[data-family=resolve]').click()
        page.locator('[data-family=sync]').click()
        page.get_by_text('Modifications synchronisées.',exact=True).wait_for()
        assert remote['revision']==3
        page.locator('[data-family=local]').click()
        nav('house')
        assert 'Paprika familial' not in page.locator('main').inner_text()
        assert page.evaluate("!(localStorage.getItem('carnet-cuisine-v2')||'').includes('Paprika familial')")
        browser.close()
    server.shutdown()
    print('OK : connexion simulée, changements familiaux isolés, synchronisation et conflit explicite')

if __name__=='__main__':
    run()
