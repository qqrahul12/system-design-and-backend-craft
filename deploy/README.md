# Run CineMind on one server

One small Ubuntu server runs everything: website, API, PostgreSQL, Redis, HTTPS and daily backups. It restarts by itself after a crash or reboot.
The same files work on Oracle Cloud's Always Free server and on a paid one such as DigitalOcean.

You need a domain name, because HTTPS certificates are issued for a name. Your own domain is best; a free name from a service such as duckdns.org also works.

**First, replace every password and key that was ever committed to this repository.** They are still in its public history.

## 1. Create the server

### Oracle Cloud, free
1. Sign up at [oracle.com/cloud/free](https://www.oracle.com/cloud/free/). Choose the home region carefully: free servers exist only there.
2. Create an instance:
   - Image: **Ubuntu 24.04**
   - Shape: **VM.Standard.A1.Flex**, **1 OCPU and 2 GB** of memory. If Oracle has none left, **VM.Standard.E2.1.Micro** (1 GB) also works, but is slower: starting takes a few minutes.
   - Networking: a public subnet, with a public IPv4 address
   - Add your SSH public key
3. In the subnet's security list, add ingress rules from `0.0.0.0/0` for TCP ports **80** and **443**. SSH (22) is normally there already.

Good to know:
- "Out of host capacity" means that no free server is available at the moment. Try another availability domain, or later.
- Oracle may take back an idle server: one where CPU and network use both stay under 20% for 7 days. On A1, memory must be under 20% too, which is why this guide uses 2 GB there and not the full 12 GB. A quiet site on E2.1.Micro can easily count as idle. Set up off-server backups (step 4).
- Do not use `ufw` on Oracle's Ubuntu images. Oracle warns that the server might not start again.

### DigitalOcean, paid
Create a Basic Droplet with **Ubuntu 24.04** and **2 GB**, add your SSH key, and turn on backups.

## 2. Point the domain at the server
Create an `A` record with the server's public IP address. Wait until `nslookup your-domain` shows it.

## 3. Install
Connect with `ssh ubuntu@SERVER_IP` (Oracle) or `ssh root@SERVER_IP` (DigitalOcean), then:

```bash
git clone https://github.com/qqrahul12/system-design-and-backend-craft.git
```

```bash
system-design-and-backend-craft/deploy/setup.sh
```

It adds swap space, installs Docker, asks for the domain and the administrator's email and password, creates the other secrets, and starts the site. On an ordinary (x86) server it downloads the app, which GitHub builds from `master` after all checks pass. An ARM server, such as A1, builds the app itself. If your connection drops, run it again: it keeps your answers.

A new database has no films: sign in as the administrator and add them.

Copy `deploy/.env` somewhere safe, such as a password manager. Without `TICKET_HMAC_SECRET`, tickets that were already sold cannot be checked in.

For AI answers, put `GEMINI_API_KEY` or `GROQ_API_KEY` in `deploy/.env` and run `deploy/start.sh`.

### Optional: starting data

`data/india-launch.sql` adds cinemas in Hyderabad, Bengaluru, Mumbai and Delhi with their seats, upcoming films, and sample accounts. Run it in `deploy/`. It never changes existing rows:

```bash
sudo docker compose exec -T postgres psql -U cinemind < data/india-launch.sql
```

The sample accounts cannot sign in until you give them a password: `./set-password.sh priya.sharma@example.com`.

Showtimes are in Indian time. For another time zone, add for example `CINEMIND_TIMEZONE=Europe/London` to `.env` and run `./start.sh`.

## 4. Keep backups off the server
A backup is made every day in `deploy/backups/` and kept for 14 days. Those files are lost if the server is lost, so copy them elsewhere too.

**Oracle** (20 GB of Object Storage is free):
1. Create a private bucket.
2. In the bucket, create a *pre-authenticated request* for the whole bucket that permits object **writes**, with an expiry date a few years ahead. Leave object listing off. Put the expiry date in your calendar.
3. Put its URL in `deploy/.env` as `BACKUP_UPLOAD_URL`, then run `deploy/start.sh`.
4. Add a lifecycle rule to the bucket that deletes objects older than 60 days. It needs an [IAM policy](https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/usinglifecyclepolicies.htm).

Keep that URL secret. Test it with `sudo docker compose exec backup backup now`, and check that the file appears in the bucket.

**DigitalOcean**: the Droplet backups cover this.

## Everyday tasks
Run these in `deploy/`.

| Task | Command |
|---|---|
| Is everything healthy? | `sudo docker compose ps` (`backup` turns unhealthy when the last good backup is over 26 hours old) |
| Read the logs | `sudo docker compose logs --tail 100 api` |
| Back up now | `sudo docker compose exec backup backup now` |
| Install the newest version | `./update.sh` (backs up first) |
| Restore a backup | `./restore.sh cinemind-....dump` (the replaced data stays in the database `cinemind_before_restore`) |

After changing anything in `.env`, run `./start.sh`.

## Bring data from another PostgreSQL database
This works for servers up to PostgreSQL 16. In `deploy/`, this asks for the old database's password:

```bash
sudo docker compose exec backup pg_dump -Fc --no-owner -h OLD_HOST -U OLD_USER -d OLD_DATABASE -f /backups/old.dump
```

```bash
./restore.sh old.dump
```

The API then upgrades the old tables when it starts.

## The site does not open
- **Times out:** ports 80 and 443 are blocked. Check the security list.
- **Certificate error:** the domain does not point at this server yet. See `sudo docker compose logs caddy`.
- **502 error:** the API is not running. See `sudo docker compose logs api`.

## Test this setup
`scripts/test-deploy.sh` runs all of it on your computer with throwaway data. CI does the same.
