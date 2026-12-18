"""Simulate provider redirects without real accounts or email."""
from playwright.sync_api import sync_playwright, expect
from urllib.parse import urlsplit,parse_qs
import http.server, threading,hashlib,base64

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

server=http.server.ThreadingHTTPServer(("127.0.0.1",0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
root=f"http://127.0.0.1:{server.server_port}/"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"])
    for provider in ["google","apple"]:
        page=b.new_page(service_workers="block",viewport={"width":390,"height":844})
        page.set_default_timeout(9000)
        challenge=[]
        def route(r):
            req=r.request
            u=urlsplit(req.url)
            data={}
            if req.method=="OPTIONS": pass
            elif u.path.endswith("/settings"):
                data={"external":{provider:True}}
            elif u.path.endswith("/authorize"):
                q=parse_qs(u.query)
                assert q["provider"]==[provider] and q["redirect_to"]==[root]
                challenge.append(q["code_challenge"][0])
                return r.fulfill(status=302,headers={"Location":root+"?code=fixture"})
            elif u.path.endswith("/token"):
                payload=req.post_data_json
                assert payload["auth_code"]=="fixture"
                digest=hashlib.sha256(payload["code_verifier"].encode()).digest()
                assert challenge==[base64.urlsafe_b64encode(digest).decode().rstrip("=")]
                data={"access_token":"mock","user":{"email":"test@example.invalid"}}
            elif "academy_progress" in u.path: data=[]
            else: raise AssertionError(u.path)
            r.fulfill(json=data,headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"apikey,authorization,content-type"})
        page.route("https://*.supabase.co/**",route)
        page.goto(root+"?account=1")
        expect(page.locator("#registerPlayer")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.click("#"+provider)
        expect(page.locator("#sync")).to_be_visible()
        assert "code=" not in page.url
        page.goto(root+"?code=fixture")
        expect(page.locator("#cloudInfo")).to_contain_text("Could not complete")
        page.close()
        print(provider,"PKCE and replay check passed")
server.shutdown()
