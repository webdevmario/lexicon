"""Serve the Lexicon build with an SPA fallback, so BrowserRouter deep links work.

Usage: python3 serve.py PORT DIRECTORY  (binds 127.0.0.1; `tailscale serve` adds HTTPS)
`npm run deploy` copies this file to ~/Sites/lexicon-serve.py for the LaunchAgent.
"""

import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit


class SpaHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = self.translate_path(self.path)
        # Unknown paths without a file extension (/saved, /practice, /search) get index.html
        if not os.path.exists(path) and "." not in os.path.basename(urlsplit(self.path).path):
            self.path = "/index.html"
        return super().send_head()

    def end_headers(self):
        # Hashed assets can be cached forever; index.html must always be revalidated
        if self.path.startswith("/assets/"):
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    port, directory = int(sys.argv[1]), sys.argv[2]
    handler = partial(SpaHandler, directory=directory)
    ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()
