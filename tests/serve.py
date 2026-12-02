"""Local test server. Run from project root: python tests/serve.py."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "tests" / "results"
ARTIFACTS = {"dual-camera-simulated.docx", "meeting-minutes.docx", "report-print.html", "results.txt"}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_POST(self):
        if not self.path.startswith("/tests/results/"):
            self.send_error(404)
            return
        name = self.path.split("/")[-1]
        count = int(self.headers.get("Content-Length", "0"))
        if name not in ARTIFACTS or not 0 < count < 30_000_000:
            self.send_error(400)
            return
        OUTPUT.mkdir(exist_ok=True)
        (OUTPUT / name).write_bytes(self.rfile.read(count))
        self.send_response(204)
        self.end_headers()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 8875), Handler) as server:
        server.serve_forever()
