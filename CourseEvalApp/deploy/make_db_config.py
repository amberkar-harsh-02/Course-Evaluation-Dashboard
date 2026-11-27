"""Turn DigitalOcean's database "connection parameters" into the server's root-only database settings.

Run on the server as root:  sudo python3 make_db_config.py <fields file>
The fields file is what the DigitalOcean panel shows ("username = ...", "password = ...", "host = ...", "port = ...",
"database = ...", "sslmode = ..."). It writes:
  /etc/courseeval/database_url     postgresql://user:pass@host:port/db?sslmode=require   (read by install_app.sh)
  /etc/courseeval/pg_service.conf  the same connection for pg_dump / psql (service=courseeval)
Both are mode 600, owned by root. Nothing from the file is printed. The input file is deleted afterwards.
"""
import os
import re
import sys
from pathlib import Path
from urllib.parse import quote

NEEDED = ("username", "password", "host", "port", "database")


def parse(text: str) -> dict:
    fields = {}
    for line in text.splitlines():
        match = re.match(r"\s*([A-Za-z ]+?)\s*[=:]\s*(\S+)\s*$", line)
        if match:
            fields[match.group(1).strip().lower()] = match.group(2)
    return fields


def write_private(path: Path, text: str) -> None:
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as handle:
        handle.write(text)
    os.chmod(path, 0o600)


def main() -> None:
    source = Path(sys.argv[1])
    fields = parse(source.read_text(encoding="utf-8-sig"))
    missing = [name for name in NEEDED if not fields.get(name)]
    if missing:
        sys.exit(f"missing fields: {', '.join(missing)} (nothing was written)")
    sslmode = fields.get("sslmode", "require")
    target = Path("/etc/courseeval")
    target.mkdir(mode=0o700, exist_ok=True)
    url = (f"postgresql://{quote(fields['username'], safe='')}:{quote(fields['password'], safe='')}"
           f"@{fields['host']}:{fields['port']}/{fields['database']}?sslmode={sslmode}")
    write_private(target / "database_url", url + "\n")
    write_private(target / "pg_service.conf",
                  "[courseeval]\n" + "".join(f"{key}={fields[name]}\n" for key, name in
                                             (("host", "host"), ("port", "port"), ("dbname", "database"),
                                              ("user", "username"), ("password", "password")))
                  + f"sslmode={sslmode}\n")
    source.unlink()
    private = fields["host"].startswith("private-")
    print(f"database settings written (host on the {'private' if private else 'public'} network, sslmode={sslmode})")


if __name__ == "__main__":
    main()
