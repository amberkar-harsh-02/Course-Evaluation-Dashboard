# Deploying CourseLens

**Live since 2026-12-02 at https://otterlearning.org/courselens/** on a DigitalOcean Droplet
(`deploy@138.68.225.169`, Ubuntu 24.04, SSH key `~/.ssh/do-courseeval`, region SFO3), with a DigitalOcean managed
PostgreSQL database (`courseeval-db`, reached over the private network). `otterlearning.org` is registered at Porkbun
(A record -> the Droplet, `www` CNAME). Caddy gets and renews the HTTPS certificates itself.

The old lab server (`ubuntu@15.204.118.48`, key `~/.ssh/quiz-app-deploy`) now only redirects
`secotterlab.org/course-eval-app/*` to `otterlearning.org/courselens/*`. Its old app is stopped but kept intact as a
fallback until mid-December 2026.

On the Droplet:
- **`courseeval-ocr`:** comment extraction on 127.0.0.1:8020.
- **`courseeval-api`:** the app API on 127.0.0.1:8010. It runs the NLP pipeline in-process.
- **Caddy:** `Caddyfile.droplet`; the site address comes from `/etc/systemd/system/caddy.service.d/courseeval-site.conf`
  (`COURSEEVAL_SITE=otterlearning.org`, `COURSEEVAL_WWW=www.otterlearning.org`). Website files: `/var/www/course-eval-app`.
- **Database settings:** root-only `/etc/courseeval/database_url` and `/etc/courseeval/pg_service.conf`
  (written by `make_db_config.py`); nightly `pg_dump` to `/var/backups/courseeval`, plus DigitalOcean's own backups.
- **Firewall:** `ufw` allows only 22, 80 and 443; SSH is key-only, root login off.

Layout on the server:
- **Code:** `/opt/courseeval/{OCR,NLP,CourseEvalApp/backend}`, with one venv at `/opt/courseeval/venv`.
- **Data:**
  - uploads: `/var/lib/courseeval/storage`
  - LLM cache: `/var/lib/courseeval/llm_cache.sqlite`
  - nightly database dumps: `/var/backups/courseeval` (kept 14 days)
- **Secrets:** `/opt/courseeval/CourseEvalApp/backend/.env` and `/opt/courseeval/NLP/.env`. They are created once by
  `install_app.sh`, owned by root and readable by the `courseeval` service account (mode 640), and are never overwritten.
- **Ownership:** the code folder `/opt/courseeval` (including the venv) is owned by root. The services run as
  `courseeval` with `ProtectSystem=strict`, so they can only write `/var/lib/courseeval` and their private `/tmp`.
  A compromised service therefore cannot change code that root runs on the next deploy.

## Scripts (run from your laptop; each is safe to re-run)

Deploy inputs go to a private folder in the deploying account's home, `~/courseeval-deploy` (mode 700), never to
the shared `/tmp`. The scripts refuse inputs that are links, owned by another account, or writable by others.

| Script | What it does |
|---|---|
| `setup_db.sh` | First time only: service account, folders, Postgres role and database (the password is passed on standard input, never on a command line) |
| `install_app.sh` | Installs or updates code (from `~/courseeval-deploy/courseeval-code.tar.gz`), Python packages, config, services and the backup job, then restarts the services. The first run after this change rebuilds the venv as root, which takes a few minutes. |
| `apply_caddy.sh` | Publishes the website (from `~/courseeval-deploy/course-eval-app-dist`) and installs `~/courseeval-deploy/Caddyfile.new`. If the new Caddy config doesn't validate, it restores the old one. |

## Update the live site after code changes

Run these in Git Bash from `Main/`:

```bash
K="-i $HOME/.ssh/do-courseeval"; H=deploy@138.68.225.169; D=courseeval-deploy

# Backend + pipeline + OCR code
TMP=$(mktemp -d)
tar -czf $TMP/courseeval-code.tar.gz OCR/main.py OCR/extractors.py OCR/train_model.py OCR/requirements.txt   NLP/main.py NLP/data.py NLP/settings.py NLP/llm_cache.py NLP/llm_context.py NLP/model_catalog.py NLP/guardrails.py   NLP/requirements.txt NLP/HUMAN_CATEGORIZED_OUTPUT.csv NLP/HUMAN_SENTIMENT_BASELINE.csv   CourseEvalApp/backend/*.py CourseEvalApp/backend/requirements.txt
scp $K $TMP/courseeval-code.tar.gz CourseEvalApp/deploy/install_app.sh $H:$D/
ssh $K $H "sudo bash ~/$D/install_app.sh"
rm -rf $TMP

# Website (served at /courselens/, the default build path)
(cd CourseEvalApp/frontend && npm run build)
ssh $K $H "rm -rf ~/$D/course-eval-app-dist && mkdir -m 755 ~/$D/course-eval-app-dist"
scp $K -r CourseEvalApp/frontend/dist/. $H:$D/course-eval-app-dist/
scp $K CourseEvalApp/deploy/Caddyfile.droplet $H:$D/Caddyfile.new
scp $K CourseEvalApp/deploy/apply_caddy.sh $H:$D/
ssh $K $H "chmod 644 ~/$D/Caddyfile.new; sudo SITE_DIR=/var/www/course-eval-app bash ~/$D/apply_caddy.sh"
```

Back up the database before schema changes:
`ssh $K $H 'sudo sh -c "PGSERVICEFILE=/etc/courseeval/pg_service.conf pg_dump -Fc service=courseeval > /var/backups/courseeval/manual-$(date +%F-%H%M).dump"'`

## Useful commands on the server

```bash
sudo systemctl status courseeval-api courseeval-ocr
sudo journalctl -u courseeval-api -n 100          # logs
sudo systemctl restart courseeval-api             # after editing a .env file
ls /var/backups/courseeval                        # nightly database dumps
```
