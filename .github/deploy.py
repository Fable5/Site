"""Publish changed static files to nodstar.ru. Manual runs only check access."""
import ftplib
import hashlib
import io
import json
import os
from pathlib import Path
import ssl
import subprocess
from urllib.parse import quote
from urllib.request import urlopen


STATE = ".nodstar-published-v1.json"
MEDIA = {
    ".svg", ".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".ico",
    ".woff", ".woff2", ".ttf", ".otf", ".mp4", ".webm",
}
DEMO_FILES = MEDIA | {
    ".html", ".js", ".mjs", ".css", ".webmanifest", ".json",
    ".glb", ".gltf", ".bin", ".hdr", ".ktx2", ".wasm",
}


def is_public(path):
    if any(part.startswith(".") or part == "node_modules" for part in path.parts):
        return False
    license_file = path.name.endswith("-OFL.txt") or path.match("OFL-*.txt")
    if path.parts[0] == "demo":
        # Only ready-to-serve projects, never a build environment or server code.
        if len(path.parts) < 3 or path.name in {
            "package.json", "package-lock.json", "tsconfig.json", "jsconfig.json",
            "vite.config.js", "vite.config.mjs", "webpack.config.js",
        }:
            return False
        return path.suffix.lower() in DEMO_FILES or license_file
    if path.parts[0] == "assets":
        return path.suffix in MEDIA or license_file
    if len(path.parts) == 1:
        return path.suffix in {".js", ".css", ".html"} or path.name in {
            "favicon.png", "favicon.svg", "robots.txt", "sitemap.xml"
        }
    return len(path.parts) == 2 and path.name == "index.html"


def public_files():
    tracked = subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0")
    files = set()
    for name in filter(None, tracked):
        path = Path(name)
        if not is_public(path):
            continue
        if (path.is_absolute() or ".." in path.parts or "\\" in name
                or "\n" in name or "\r" in name or not path.is_file()
                or any(p.is_symlink() for p in (path, *path.parents))):
            raise SystemExit(f"Unsafe or missing file: {name!r}")
        files.add(name)
    if not {"index.html", "style.css"} <= files:
        raise SystemExit("Missing site files")
    for folder in {name.split("/")[1] for name in files if name.startswith("demo/")}:
        if f"demo/{folder}/index.html" not in files:
            raise SystemExit(f"Missing demo/{folder}/index.html")
    # Dependencies first, then demo pages, then the pages linking to them.
    def order(name):
        return (name.endswith(".html"), not name.startswith("demo/"), name == "index.html", name)
    return sorted(files, key=order)


def retrieve(ftp, name, consume):
    try:
        ftp.retrbinary("RETR " + name, consume, blocksize=65536)
    except ftplib.error_perm as error:
        if not str(error).startswith("550 "):
            raise
        return False
    return True


def read_state(ftp):
    buffer = io.BytesIO()
    if not retrieve(ftp, STATE, buffer.write):
        return {}
    try:
        state = json.loads(buffer.getvalue())
    except (ValueError, UnicodeError):
        print("Invalid publish state. Comparing files on the server.")
        return {}
    return state if isinstance(state, dict) else {}


def upload(ftp, name, source):
    ftp.storbinary("STOR " + name + ".upload", source, blocksize=65536)
    ftp.rename(name + ".upload", name)


def save_state(ftp, state):
    data = json.dumps(state, sort_keys=True, ensure_ascii=False).encode()
    upload(ftp, STATE, io.BytesIO(data))


def ensure_directories(ftp, names):
    directories = {p for name in names for p in Path(name).parents if p != Path(".")}
    created = set()
    base = ftp.pwd()
    for directory in sorted(directories):
        try:
            ftp.mkd(directory.as_posix())
            created.add(directory)
        except ftplib.error_perm:
            # Only continue if the directory already exists and is accessible.
            ftp.cwd(directory.as_posix())
            ftp.cwd(base)
    return created


def publish(ftp, files):
    previous = read_state(ftp)
    current = {}
    for name in files:
        with open(name, "rb") as source:
            current[name] = hashlib.file_digest(source, "sha256").hexdigest()
    if previous == current:
        print("Site is up to date. No uploads.")
        return

    changed = [name for name in files if previous.get(name) != current[name]]
    created = ensure_directories(ftp, changed)
    pending = []
    for name in changed:
        # Bootstrap and interrupted uploads: check actual bytes before overwriting.
        if name not in previous and Path(name).parent not in created:
            digest = hashlib.sha256()
            if retrieve(ftp, name, digest.update) and digest.hexdigest() == current[name]:
                continue
        pending.append(name)

    # Invalidate old hashes BEFORE replacing files. Even a rollback after a
    # partial upload must re-check the uncertain paths on the server.
    if any(name in previous for name in pending):
        safe = {name: digest for name, digest in current.items() if name not in pending}
        save_state(ftp, safe)
    for name in pending:
        with open(name, "rb") as source:
            upload(ftp, name, source)
        print(f"Published {name}")
    save_state(ftp, current)
    print(f"Published {len(pending)} of {len(files)} site files.")
    removed = previous.keys() - current.keys()
    if removed:
        print(f"No longer tracked for publication, kept on server: {sorted(removed)}")


def verify_demos(files):
    """Report public HTTPS results separately from successful FTPS transfers."""
    for name in files:
        path = Path(name)
        if not (len(path.parts) == 3 and path.parts[0] == "demo" and path.name == "index.html"):
            continue
        url = "https://nodstar.ru/" + quote(path.parent.as_posix()) + "/"
        expected = path.read_bytes()
        try:
            with urlopen(url, timeout=12) as response:
                if (response.status == 200 and response.geturl() == url
                        and response.read(len(expected) + 1) == expected):
                    print(f"Verified {url} HTTP 200, HTML matches commit")
                else:
                    print(f"::warning::{url} returned HTTP {response.status}, check redirect or HTML")
        except OSError as error:
            print(f"::warning::Could not verify {url} after upload: {error}")


def main():
    user, password, root = (os.environ[key] for key in ("REG_USER", "REG_PASSWORD", "REG_PATH"))
    if not user or not password or not root or ".." in root.split("/"):
        raise SystemExit("Check REG_USER, REG_PASSWORD and REG_PATH")
    files = public_files()
    with ftplib.FTP_TLS(context=ssl.create_default_context(), timeout=45) as ftp:
        ftp.connect("server172.hosting.reg.ru", 21)
        ftp.auth()
        ftp.login(user, password)
        ftp.prot_p()
        ftp.cwd(root)
        ftp.voidcmd("TYPE I")
        for name in ("index.html", "style.css", "yandex_5b6b9b6cfd04fadb.html"):
            if not ftp.size(name):
                raise SystemExit("Check the nodstar.ru directory")
        if os.environ.get("PUBLISH") != "true":
            print("FTPS login and site directory verified. No changes.")
            return
        if any("nodstarcorp@gmail.com" in Path(name).read_text(encoding="utf-8")
               for name in files if name.endswith(".html")):
            raise SystemExit("Check contact email before replacing info@nodstar.ru")
        publish(ftp, files)
    verify_demos(files)


if __name__ == "__main__":
    main()
