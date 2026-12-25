"""Publish static files to nodstar.ru. Manual runs only check access."""
import ftplib
import os
from pathlib import Path
import ssl
import subprocess


def public_files():
    tracked = subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0")
    files = []
    for name in filter(None, tracked):
        path = Path(name)
        if name == "CNAME" or name.startswith(".") or path.suffix.lower() == ".md":
            continue
        if path.is_symlink() or not path.is_file() or any(
            part.startswith(".") for part in path.parts
        ) or "\n" in name or "\r" in name:
            raise SystemExit("Unsafe file path")
        if path.parts[0] == "assets":
            allowed = path.suffix in {".svg", ".png", ".jpg", ".webp", ".woff2", ".mp4", ".webm"} or name.endswith("-OFL.txt")
        elif len(path.parts) == 1:
            allowed = path.suffix in {".js", ".css", ".html"} or name in {
                "favicon.png", "favicon.svg", "robots.txt", "sitemap.xml"
            }
        else:
            allowed = len(path.parts) == 2 and path.name == "index.html"
        if allowed:
            files.append(name)
    if not {"index.html", "style.css"} <= set(files):
        raise SystemExit("Missing site files")
    return sorted(files, key=lambda name: (name.endswith(".html"), name == "index.html"))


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
        directories = {parent for name in files for parent in Path(name).parents if parent != Path(".")}
        for directory in sorted(directories):
            try:
                ftp.mkd(directory.as_posix())
            except ftplib.error_perm:
                # Verify that this directory already exists and is accessible.
                base = ftp.pwd()
                ftp.cwd(directory.as_posix())
                ftp.cwd(base)
        for name in files:
            with open(name, "rb") as source:
                ftp.storbinary("STOR " + name + ".upload", source)
            ftp.rename(name + ".upload", name)
        print(f"Published {len(files)} files")


if __name__ == "__main__":
    main()
