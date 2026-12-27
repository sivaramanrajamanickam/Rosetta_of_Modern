"""One small interface to any language model: ask(prompt) -> text. Keys come from the environment, never from a file."""
import json
import os
import urllib.request


class Gemini:
    name = "gemini"
    base = "https://generativelanguage.googleapis.com/v1beta/models"

    def __init__(self, model=None, key=None):
        self.model = model or os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
        self.key = key or os.environ.get("GEMINI_API_KEY", "")
        self.tokens = 0
        if not self.key:
            raise RuntimeError("Set GEMINI_API_KEY first.")

    def ask(self, prompt, temperature=0.9):
        body = {"contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": {"maxOutputTokens": 30000, "temperature": temperature, "responseMimeType": "application/json"}}
        req = urllib.request.Request(f"{self.base}/{self.model}:generateContent", json.dumps(body).encode(),
                                     {"content-type": "application/json", "x-goog-api-key": self.key})
        with urllib.request.urlopen(req, timeout=280) as r:
            data = json.load(r)
        self.tokens += data.get("usageMetadata", {}).get("totalTokenCount", 0)
        parts = data["candidates"][0].get("content", {}).get("parts", [])
        return "".join(p.get("text", "") for p in parts if not p.get("thought"))


class Replay:
    """Answers from a list. Used by the tests, so they cost nothing."""
    name, model, tokens = "replay", "replay", 0

    def __init__(self, answers):
        self.answers = list(answers)

    def ask(self, prompt, temperature=0.9):
        return self.answers.pop(0)


PROVIDERS = {"gemini": Gemini}
