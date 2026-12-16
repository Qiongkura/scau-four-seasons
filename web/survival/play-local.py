# SPDX-License-Identifier: MIT
"""Serve only the current game on loopback with reloading enabled."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from shutil import copyfileobj
from bundle import VERSION

page=Path(__file__).resolve().parents[1]/'dist'/'scau-100.html'
class Game(BaseHTTPRequestHandler):
    def do_GET(self):
        if urlsplit(self.path).path not in ('/','/scau-100.html',f'/scau-100-v{VERSION}.html'):
            self.send_error(404)
            return
        with page.open('rb') as src:
            self.send_response(200)
            self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Cache-Control','no-store')
            self.send_header('Content-Length',str(page.stat().st_size))
            self.end_headers()
            if self.command=='GET':
                copyfileobj(src,self.wfile,512*1024)
    do_HEAD=do_GET
    def log_message(self,*args):
        pass

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',48176),Game) as server:
        print(f'http://127.0.0.1:48176/scau-100-v{VERSION}.html',flush=True)
        server.serve_forever()
