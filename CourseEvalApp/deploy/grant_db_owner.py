"""One-time fix for a DigitalOcean managed database (PostgreSQL 15+): make the app's user own its database.

A database created in the DigitalOcean panel belongs to `doadmin`, and since PostgreSQL 15 only the database owner may
create tables in the `public` schema. This hands the database `courseeval` to the user `courseeval`.

Run on the server:  sudo python3 grant_db_owner.py <doadmin fields file>
The fields file holds the doadmin connection parameters as shown in the DigitalOcean panel. The password goes to psql
through the PGPASSWORD environment variable (never the command line), nothing from the file is printed, and the file
is deleted afterwards.
"""
import os
import subprocess
import sys
from pathlib import Path

from make_db_config import parse

APP_DB = "courseeval"
APP_USER = "courseeval"


def main() -> None:
    source = Path(sys.argv[1])
    try:
        fields = parse(source.read_text(encoding="utf-8-sig"))
        missing = [name for name in ("username", "password", "host", "port") if not fields.get(name)]
        if missing:
            sys.exit(f"missing fields: {', '.join(missing)} (nothing was changed)")
        env = {**os.environ, "PGPASSWORD": fields["password"], "PGSSLMODE": fields.get("sslmode", "require")}
        sql = (f'ALTER DATABASE "{APP_DB}" OWNER TO "{APP_USER}";\n'
               f'\\connect "{APP_DB}"\n'
               f'GRANT ALL ON SCHEMA public TO "{APP_USER}";\n')
        result = subprocess.run(["psql", "-v", "ON_ERROR_STOP=1", "-q", "-h", fields["host"], "-p", fields["port"],
                                 "-U", fields["username"], "-d", "defaultdb"],
                                input=sql, text=True, env=env, capture_output=True)
        if result.returncode != 0:
            sys.exit("psql failed: " + result.stderr.strip().splitlines()[-1][:300])
        print(f"database {APP_DB} now belongs to {APP_USER}")
    finally:
        source.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
