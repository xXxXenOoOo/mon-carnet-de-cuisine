"""Parcours réel dans Chromium, avec serveur statique temporaire."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from os import environ
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def run():
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=Path(__file__).resolve().parents[1]))
    Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        engine = environ.get('CUISINE_ENGINE','chromium')
        browser = (pw.webkit.launch() if engine=='webkit' else
                   pw.chromium.launch(executable_path=environ.get('CHROMIUM_PATH'),args=['--no-proxy-server']))
        ctx = browser.new_context(viewport={'width':360,'height':800},is_mobile=True,has_touch=True)
        ctx.route('https://**/*',lambda route: route.abort())
        page = ctx.new_page()
        errors = []
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('dialog',lambda d: d.accept())
        page.goto(url, wait_until='domcontentloaded')
        page.locator('[data-open="051"]').wait_for()
        assert page.locator('[data-open]').count()==62
        page.locator('[data-fav="051"]').click()
        nav=lambda name: page.locator(f'nav [data-view="{name}"]').click()
        nav('favorites')
        assert page.locator('[data-open]').count()==1
        page.locator('[data-open="051"]').click()
        expected=int(page.locator('.portion output').inner_text())+1
        page.locator('#plus').click()
        page.locator('#add').click()
        assert page.locator('[data-portions]').input_value()==str(expected)
        page.locator('[data-buy]:enabled').first.check()
        page.reload(wait_until='domcontentloaded')
        page.locator('[data-open]').first.wait_for()
        nav('shopping')
        assert page.locator('[data-buy]:enabled:checked').count()==1
        page.locator('#hideHome').check()
        assert page.locator('[data-buy]:disabled').count()==0
        page.get_by_text('Ajouter un article libre',exact=True).click()
        form=page.locator('[data-form="article"]')
        form.locator('[name=name]').fill('<Papier cuisson>')
        form.locator('button').click()
        assert page.get_by_text('<Papier cuisson>',exact=True).count()==1
        row=page.locator('.v-row').filter(has_text='<Papier cuisson>')
        row.get_by_text('Modifier').click()
        page.locator('dialog input[name=qty]').fill('2')
        page.locator('dialog form button').click()
        assert '2' in row.inner_text()
        with page.expect_download() as downloaded:
            page.locator('[data-action=export]').click()
        assert '<Papier cuisson>' in Path(downloaded.value.path()).read_text()
        nav('house')
        page.locator('[data-form=pantry] input').fill('Moutarde')
        page.locator('[data-form=pantry] button').click()
        nav('menus')
        page.locator('[data-form=plan] button').click()
        assert page.locator('[data-lock]').count()==3
        first=page.locator('[data-lock]').first
        first.check()
        first_recipe=page.locator('section strong').first.inner_text()
        page.locator('[data-slot-n]').first.fill('4')
        page.locator('[data-slot-n]').first.press('Tab')
        page.locator('[data-action=replace]').first.click()
        page.locator('[data-form=plan] button').click()
        assert first.is_checked() and first_recipe==page.locator('section strong').first.inner_text()
        assert page.locator('[data-slot-n]').first.input_value()=='4'
        page.locator('[data-action=transfer]').click()
        assert page.locator('[data-action=detach]').count()==1
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.locator('[data-action=clear]').click()
        nav('house')
        assert 'Moutarde' in page.locator('main').inner_text()
        page.evaluate('navigator.serviceWorker.ready')
        page.wait_for_function('!!navigator.serviceWorker.controller')
        # Stop the origin itself. WebKit's protocol-level offline switch can abort
        # navigations before a service worker gets the fetch event.
        server.shutdown()
        server.server_close()
        assert page.evaluate("fetch('/offline-probe', {cache:'no-store'}).then(()=>false,()=>true)")
        page = ctx.new_page()
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(url,wait_until='domcontentloaded')
        page.locator('[data-open="051"]').wait_for()
        nav('menus')
        assert page.locator('[data-lock]').first.is_checked()
        assert not errors, errors
        print('OK : carnet, favoris, panier, édition, export, maison, menus, persistance, hors connexion à 360 px')
        browser.close()
    server.shutdown()

if __name__=='__main__':
    run()
