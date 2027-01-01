"""Reads the picture script of a chapter: who is seen, where, with which face, and how close the camera is.
A chapter without a script still gets pictures: the app then places the people of each scene itself."""
from . import story

PLACES = {"corridor": "corridor", "class_1a": "classroom", "room_9": "room9", "bus_stop": "bus", "jun_home": "home", "shops": "street", "field": "field", "office": "office", "key_shop": "keyshop", "forest_trail": "forest", "waterfall": "waterfall"}
DRAWN = {"classroom", "corridor", "field", "gate", "office", "library", "canteen", "hall", "garden", "church", "store", "room9", "street", "keyshop", "bus", "home", "forest", "waterfall"}
LIGHT = {"morning", "day", "evening", "night", "rain"}
SHOTS = {"", "wide", "group", "two", "close"}
POSES = {"idle", "wave", "point", "think", "hips", "cheer", "hold", "shrug", "sorry", "walk", "punch", "block", "kick", "power", "fall"}
FACES = {"happy", "laugh", "neutral", "sad", "worried", "surprised", "angry", "think"}
THINGS = {"map", "fan", "box", "book", "book2", "book3", "envelope", "ball", "boards", "keywall", "counter", "table", "oil", "can", "board", "bucket", "photoboards", "van", "rubbish", "signboard"}
SHOWN = {"map", "coin", "fan", "box", "notebook", "keyring", "key", "shinykey", "envelope", "budget", "receipt", "keywall", "four", "lock", "pen", "ball", "five", "table", "oil", "can", "page", "door", "photo", "coins", "oldletter", "clubmoney", "sketch", "sketchold", "bell", "drop", "bag", "openbox", "greenmap", "form", "newnote", "budget100", "plug", "ants", "hornbill", "redcross", "tin", "sign"}

ROOM = 200  # the least distance between two people


def light(time):
    hour = int(time[:2])
    return "morning" if hour < 10 else "day" if hour < 17 else "evening" if hour < 20 else "night"


def person(text, seen, where, errors):
    name, *rest = text.split()
    if name.startswith("-"):
        seen.pop(name[1:], None)
        return
    if len(rest) != 3:
        errors.append(f"{where}: '{text}' needs a name, a position, a pose and a face")
        return
    old = seen.get(name)
    if "." in rest and not old:
        errors.append(f"{where}: {name} is not in the picture yet")
        return
    x, pose, face = [old[k] if v == "." else v for k, v in zip(("at", "pose", "face"), rest)]
    if not str(x).rstrip("<").isdigit() or not 0 <= int(str(x).rstrip("<")) <= 1600 or pose not in POSES or face not in FACES:
        errors.append(f"{where}: '{text}' has a position, pose or face that does not exist")
        return
    seen[name] = {"at": x, "pose": pose, "face": face}


def read(text, scenes, lines, characters):
    """scenes: the scenes of the chapter in the bible. lines: {scene: [line numbers]}. Returns ({scene: beats}, errors)."""
    out, errors, scene, beats, seen, things, place = {}, [], None, None, {}, [], None
    for raw in text.splitlines():
        row = raw.strip()
        if not row or row.startswith("#"):
            continue
        if row.startswith(("== ", "-- ")):
            parts = row[3:].split()
            if row.startswith("== "):
                scene, seen, things, beats = parts.pop(0), {}, [], []
                out[scene] = beats
            else:
                things = []  # furniture does not walk to the next place
            if scene not in lines:
                errors.append(f"the pictures name {scene}, which is not in the chapter")
            if len(parts) != 2 or parts[0] not in DRAWN or parts[1] not in LIGHT:
                errors.append(f"{scene}: '{row}' needs a place and a light that exist")
                parts = ["classroom", "day"]
            place = parts
            continue
        no, shot, people, stuff, sound = ([x.strip() for x in row.split("|")] + [""] * 5)[:5]
        where = f"{scene}-{no}"
        if no not in lines.get(scene, []):
            errors.append(f"{where}: the pictures name a line that does not exist")
        if shot.startswith("show "):
            if shot[5:] not in SHOWN:
                errors.append(f"{where}: there is no drawing called {shot[5:]}")
        elif shot not in SHOTS:
            errors.append(f"{where}: the shot '{shot}' does not exist")
        for p in filter(None, (x.strip() for x in people.split(";"))):
            person(p, seen, where, errors)
        errors += [f"{where}: {k} has no drawing" for k in seen if k not in characters]
        row_x = sorted((int(str(v["at"]).rstrip("<")), k) for k, v in seen.items())
        errors += [f"{where}: {a[1]} and {b[1]} stand on top of each other, keep {ROOM} between them" for a, b in zip(row_x, row_x[1:]) if b[0] - a[0] < ROOM]
        if stuff:
            things = [] if stuff == "none" else [x.strip() for x in stuff.split(",")]
            errors += [f"{where}: there is no drawing called {x}" for x in things if x not in THINGS]
        beats.append({"line": no, "place": place[0], "light": place[1], "shot": shot, "sound": sound, "things": things,
                      "cast": [{"id": k, "x": int(str(v["at"]).rstrip("<")), "flip": str(v["at"]).endswith("<"), "pose": v["pose"], "expr": v["face"]} for k, v in seen.items()],
                      "set": [p.split()[0] for p in (x.strip() for x in people.split(";")) if p and not p.startswith("-")]})
    for s in scenes:
        if s["id"] not in out or not out[s["id"]]:
            out[s["id"]] = [plain(s, lines.get(s["id"], ["010"])[0])]
        elif out[s["id"]][0]["line"] != lines[s["id"]][0]:
            errors.append(f"{s['id']}: the first picture must be for the first line")
    return out, errors


def plain(scene, first):
    """Everybody of the scene in a row, looking at the middle."""
    n = len(scene["cast"])
    xs = [800] if n < 2 else [round(280 + 1040 * i / (n - 1)) for i in range(n)]
    return {"line": first, "place": PLACES.get(scene["place"], "classroom"), "light": light(scene["time"]), "shot": "wide", "sound": "", "things": [],
            "cast": [{"id": k, "x": x, "flip": x > 800, "pose": "idle", "expr": "neutral"} for k, x in zip(scene["cast"], xs)], "set": []}


def load(chapter, segments, characters):
    file = story.CONTENT / chapter["file"].replace(".txt", ".comic.txt")
    lines = {}
    for s in segments:
        lines.setdefault(s.scene, []).append(s.id.rsplit("-", 1)[1])
    return read(file.read_text(encoding="utf-8") if file.exists() else "", chapter["scenes"], lines, characters)
