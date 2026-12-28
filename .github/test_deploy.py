"""Run locally with python .github/test_deploy.py, no FTPS credentials needed."""
import ftplib
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import deploy


class Server:
    def __init__(self):
        self.data = {}
        self.sent = []
        self.fail_on = None
        self.directories = {Path(".")}

    def pwd(self):
        return "."

    def cwd(self, name):
        if Path(name) not in self.directories:
            raise ftplib.error_perm("550 No directory")

    def mkd(self, name):
        self.cwd(Path(name).parent)
        if Path(name) in self.directories:
            raise ftplib.error_perm("550 Already exists")
        self.directories.add(Path(name))

    def retrbinary(self, command, consume, blocksize):
        name = command.removeprefix("RETR ")
        if name not in self.data:
            raise ftplib.error_perm("550 No file")
        consume(self.data[name])

    def storbinary(self, command, stream, blocksize):
        name = command.removeprefix("STOR ")
        self.cwd(Path(name).parent)
        self.sent.append(name.removesuffix(".upload"))
        self.data[name] = stream.read()

    def rename(self, old, new):
        if new == self.fail_on:
            raise ConnectionError("Interrupted")
        self.data[new] = self.data.pop(old)

    def sync(self, files):
        self.sent.clear()
        deploy.publish(self, files)
        return [name for name in self.sent if name != deploy.STATE]


class PublishTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(folder.name)
        self.files = ["demo/test/images/pic.webp", "demo/test/index.html", "index.html"]
        for name in self.files:
            Path(name).parent.mkdir(parents=True, exist_ok=True)
            Path(name).write_bytes(b"old")
        self.ftp = Server()

    def test_existing_site_and_nested_demo(self):
        self.ftp.data["index.html"] = b"old"
        self.assertEqual(self.ftp.sync(self.files), self.files[:2])
        self.assertEqual(self.ftp.sync(self.files), [])
        self.assertEqual(self.ftp.sent, [])
        Path(self.files[0]).write_bytes(b"new")
        self.assertEqual(self.ftp.sync(self.files), self.files[:1])

    def test_failed_release_and_rollback(self):
        self.ftp.sync(self.files)
        for name in self.files:
            Path(name).write_bytes(b"new")
        self.ftp.fail_on = self.files[1]
        with self.assertRaises(ConnectionError):
            self.ftp.sync(self.files)
        self.ftp.fail_on = None
        Path(self.files[0]).write_bytes(b"old")
        self.assertEqual(self.ftp.sync(self.files), self.files)
        self.assertEqual(self.ftp.data[self.files[0]], b"old")

    def test_interrupted_retry_skips_completed_files(self):
        self.ftp.fail_on = self.files[1]
        with self.assertRaises(ConnectionError):
            self.ftp.sync(self.files)
        self.ftp.fail_on = None
        self.assertEqual(self.ftp.sync(self.files), self.files[1:])
        self.ftp.data[deploy.STATE] = b"bad state"
        self.assertEqual(self.ftp.sync(self.files), [])
        self.assertEqual(self.ftp.sync(["index.html"]), [])
        self.assertIn(self.files[0], self.ftp.data)

    def test_https_check_only_requests_demo_folders(self):
        with patch.object(deploy, "urlopen") as request, patch("builtins.print") as log:
            response = request.return_value.__enter__.return_value
            response.status = 200
            response.geturl.return_value = "https://nodstar.ru/demo/test/"
            response.read.return_value = b"old"
            deploy.verify_demos(self.files)
            request.assert_called_once_with("https://nodstar.ru/demo/test/", timeout=12)
            self.assertIn("HTML matches commit", log.call_args.args[0])
            response.read.return_value = b"other"
            deploy.verify_demos(self.files)
            self.assertIn("::warning::", log.call_args.args[0])
            request.side_effect = TimeoutError()
            deploy.verify_demos(self.files)
            self.assertIn("::warning::", log.call_args.args[0])

    def test_filter(self):
        for name in ("demo/a/.env", "demo/a/.git/file.js", "demo/a/node_modules/file.js",
                     "demo/a/package.json", "demo/a/test.php", "demo/a/tool.py", "demo/a/source.psd"):
            self.assertFalse(deploy.is_public(Path(name)))
        for name in ("demo/a/css/site.css", "demo/a/model.glb", "demo/a/assets/OFL-font.txt"):
            self.assertTrue(deploy.is_public(Path(name)))

    def test_order_and_missing_entry(self):
        Path("style.css").touch()
        names = ["index.html", "style.css", *self.files[:2]]
        with patch.object(deploy.subprocess, "check_output", return_value="\0".join(names).encode()):
            files = deploy.public_files()
            self.assertEqual(files[-2:], ["demo/test/index.html", "index.html"])
        with patch.object(deploy.subprocess, "check_output", return_value="\0".join(names[:-1]).encode()):
            with self.assertRaises(SystemExit):
                deploy.public_files()


if __name__ == "__main__":
    unittest.main()
