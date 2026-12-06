"""Run with python3 web/server.py, then open the printed URL."""

import json
import secrets
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from string import ascii_lowercase
from threading import Lock
from time import monotonic

from dictionary import WORDS

ROOT = Path(__file__).resolve().parents[1]
NAMES = ("random", "simple", "frequency", "betterfrequency", "largestnumgroups", "entropy")
LIMIT = 6


def load_strategies():
    strategies = {}
    for name in NAMES:
        spec = spec_from_file_location(f"strategy_{name}", ROOT / f"{name}.py")
        module = module_from_spec(spec)
        spec.loader.exec_module(module)
        strategies[name] = getattr(module, "guess", None)
    return strategies


class Round:
    def __init__(self, strategy):
        self.strategy = strategy
        self.word = secrets.choice(WORDS)
        self.guessed = []
        self.updated = monotonic()

    def view(self):
        pattern = "".join(c if c in self.guessed else "_" for c in self.word)
        misses = sum(c not in self.word for c in self.guessed)
        status = "won" if "_" not in pattern else "lost" if misses == LIMIT else "playing"
        return dict(pattern=pattern, guessed=self.guessed.copy(), misses=misses,
                    limit=LIMIT, status=status, answer=self.word if status != "playing" else None)

    def step(self):
        state = self.view()
        if state["status"] == "playing":
            letter = self.strategy(state["pattern"], tuple(self.guessed), LIMIT - state["misses"])
            if not isinstance(letter, str) or len(letter) != 1 or letter not in ascii_lowercase or letter in self.guessed:
                raise ValueError("Strategy must return one unused lowercase letter.")
            self.guessed.append(letter)
        self.updated = monotonic()
        return self.view()


class Handler(SimpleHTTPRequestHandler):
    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/strategies":
            self.reply(200, {k: callable(v) for k, v in self.server.strategies.items()})
        else:
            super().do_GET()

    def do_POST(self):
        with self.server.lock:
            if self.path.startswith("/api/new/"):
                strategy = self.server.strategies.get(self.path.split("/")[-1])
                if not callable(strategy):
                    return self.reply(400, {"error": "Select an available strategy."})
                now = monotonic()
                self.server.rounds = {k: v for k, v in self.server.rounds.items() if now - v.updated < 3600}
                token = secrets.token_urlsafe(16)
                game = self.server.rounds[token] = Round(strategy)
                return self.reply(201, dict(id=token, **game.view()))
            if self.path.startswith("/api/step/"):
                game = self.server.rounds.get(self.path.split("/")[-1])
                if game:
                    try:
                        state = game.step()
                    except Exception as exc:
                        return self.reply(422, {"error": f"Strategy error: {exc}"})
                    return self.reply(200, state)
            self.reply(404, {"error": "Round unavailable. Start a new round."})


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    handler = partial(Handler, directory=str(ROOT / "web/static"))
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        server.strategies = load_strategies()
        server.rounds = {}
        server.lock = Lock()
        print(f"Open http://127.0.0.1:{server.server_port}", flush=True)
        server.serve_forever()
