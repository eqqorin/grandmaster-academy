"""Loopback-only runner. The restricted development key never enters the page."""

import http.server, os, pathlib, urllib.request, urllib.error

root = pathlib.Path(__file__).resolve().parent.parent
key = os.environ["DEVELOPMENT_KEY"]
allowed = {p.name for p in root.glob("*.js")} | {
    "academy.css",
    "app.webmanifest",
    "index.html",
    "LICENSES.md",
    "stockfish-source.tar.gz",
}
endpoint = "https://oernkxmknkwxsiibtqbn.supabase.co/functions/v1/academy-play-dev"


class Local(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def valid(self):
        return self.headers.get("Host") == "127.0.0.1:8765"

    def do_GET(self):
        if not self.valid() or not self.path.startswith("/development/"):
            return self.send_error(404)
        name = self.path.split("?")[0].removeprefix("/development/") or "index.html"
        if name not in allowed and not name.startswith("assets/"):
            return self.send_error(404)
        path = (root / name).resolve()
        if (
            not path.is_relative_to(root)
            or not path.is_file()
            or "%" in name
            or ".." in name
        ):
            return self.send_error(404)
        self.path = "/" + name
        super().do_GET()

    def do_POST(self):
        if (
            not self.valid()
            or self.path != "/api/match"
            or self.headers.get("Origin") != "http://127.0.0.1:8765"
        ):
            return self.send_error(403)
        size = int(self.headers.get("Content-Length", "0"))
        if not 0 < size <= 1500:
            return self.send_error(413)
        headers = {"Content-Type": "application/json", "x-development": key}
        for k in ["apikey", "authorization"]:
            if k in self.headers:
                headers[k] = self.headers[k]
        try:
            r = urllib.request.urlopen(
                urllib.request.Request(
                    endpoint, data=self.rfile.read(size), headers=headers
                ),
                timeout=13,
            )
        except urllib.error.HTTPError as e:
            r = e
        except urllib.error.URLError:
            return self.send_error(503)
        self.send_response(r.status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(r.read())


os.chdir(root)
http.server.ThreadingHTTPServer(("127.0.0.1", 8765), Local).serve_forever()
