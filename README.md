# techlab-demo

Minimale Node.js/Express-App mit Live-Dashboard.  
Zeigt Container-Status, Uptime, RAM-Nutzung – auto-refresh alle 10 s.

---

## Infrastruktur

```
Internet
   ↓
DNS (netcup)
   ↓
159.195.81.126
   ↓
nginx-proxy (Container, Port 80/443)
   ↓
techlab-demo (Container, Port 3000 – nur intern)
```

---

## Dateien

```
techlab-demo/
├── src/index.js              Express-App + /health + /api/status
├── public/index.html         Mini-Dashboard (reines HTML/CSS/JS)
├── Dockerfile                Non-root, Alpine-Image
├── docker-compose.yml        Referenz (aktuell nicht genutzt)
└── nginx-techlab-demo.conf   nginx-Snippet als Vorlage
```

---

## Erstes Deployment auf dem Server

### 1. Dateien auf den Server kopieren

Vom Mac (ohne node_modules):

```bash
# node_modules lokal löschen
rm -rf techlab-demo/node_modules

scp -r techlab-demo/ root@159.195.81.126:~/
```

### 2. Dateien zum User hnu verschieben

Als root auf dem Server:

```bash
mv ~/techlab-demo /home/hnu/
chown -R hnu:hnu /home/hnu/techlab-demo
su - hnu
```

### 3. Docker Image bauen

Als hnu:

```bash
cd ~/techlab-demo
docker build -t techlab-demo .
```

### 4. Container starten

```bash
docker run -d --name techlab-demo --restart unless-stopped --network proxy techlab-demo
```

`--restart unless-stopped` sorgt dafür, dass der Container nach einem Server-Reboot automatisch neu startet.
`--network proxy` ist wichtig — nginx läuft im `proxy`-Netzwerk und kann den Container sonst nicht erreichen.

Prüfen:

```bash
docker ps
```

### 5. DNS-Eintrag anlegen

In netcup einen A-Record anlegen:

```
techlab-demo.techlab-neu-ulm.de  →  159.195.81.126
```

### 6. DNS-Propagation prüfen

Vor der Zertifikat-Ausstellung muss der DNS-Eintrag propagiert sein. Let's Encrypt prüft das ebenfalls.

```bash
ping techlab-demo.techlab-neu-ulm.de
```

Erwartete Ausgabe: IP muss `159.195.81.126` sein. Falls noch eine andere IP erscheint, warten (5–30 Minuten) und erneut prüfen.

### 7. TLS-Zertifikat erstellen

Certbot läuft als Docker-Container (definiert in `/home/hnu/nginx_proxy/docker-compose.yml`).  
Für jede neue Subdomain wird ein eigenes Issue-Script angelegt:

```bash
# Script von carpacity kopieren und anpassen
sudo cp /home/hnu/nginx_proxy/scripts/issue-carpacity-cert.sh \
        /home/hnu/nginx_proxy/scripts/issue-techlab-demo-cert.sh

# Domain in der letzten Zeile anpassen:
# -d carpacity.techlab-neu-ulm.de  →  -d techlab-demo.techlab-neu-ulm.de
sudo nano /home/hnu/nginx_proxy/scripts/issue-techlab-demo-cert.sh
```

Zertifikat ausstellen (DNS-01 Challenge über netcup, kein Port 80 nötig):

```bash
cd /home/hnu/nginx_proxy
sudo CERTBOT_EMAIL=dany.meyer@hnu.de sh scripts/issue-techlab-demo-cert.sh
```

Das Script wartet ~15 Minuten auf DNS-Propagation. Danach liegt das Zertifikat unter:

```
/home/hnu/nginx_proxy/letsencrypt/live/techlab-demo.techlab-neu-ulm.de/
├── fullchain.pem
└── privkey.pem
```

### 8. nginx-Config anlegen

```bash
nano /home/hnu/nginx_proxy/conf.d/techlab-demo.conf
```

Inhalt (analog zu carpacity.conf):

```nginx
server {
    listen 80;
    server_name techlab-demo.techlab-neu-ulm.de;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name techlab-demo.techlab-neu-ulm.de;

    ssl_certificate /etc/letsencrypt/live/techlab-demo.techlab-neu-ulm.de/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/techlab-demo.techlab-neu-ulm.de/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    location / {
        proxy_pass http://techlab-demo:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 9. nginx neu laden

```bash
docker exec nginx-proxy nginx -s reload
```

Erreichbar unter: https://techlab-demo.techlab-neu-ulm.de

---

## Nützliche Befehle

```bash
# Container-Status prüfen
docker ps

# Logs ansehen
docker logs techlab-demo

# Container stoppen
docker stop techlab-demo

# Container neu starten
docker restart techlab-demo

# Image neu bauen und Container ersetzen
docker stop techlab-demo && docker rm techlab-demo
docker build -t techlab-demo .
docker run -d --name techlab-demo --restart unless-stopped --network proxy techlab-demo
```

---

## Umgebungsvariablen

| Variable        | Default        | Beschreibung                      |
|----------------|----------------|-----------------------------------|
| `PROJECT_NAME` | `techlab-demo` | Anzeigename im Dashboard          |
| `PORT`         | `3000`         | Interner Port (nur docker-intern) |

Beispiel mit angepasstem Namen:

```bash
docker run -d --name techlab-demo --restart unless-stopped \
  -e PROJECT_NAME="MeinProjekt" techlab-demo
```

---

## Neues Semester / neues Projekt

1. Ordner kopieren, `PROJECT_NAME` anpassen
2. Neuen DNS-Eintrag in netcup anlegen
3. DNS-Propagation prüfen: `ping <subdomain>.techlab-neu-ulm.de`
4. Image bauen: `docker build -t <projektname> .`
5. Container starten: `docker run -d --name <projektname> --restart unless-stopped --network proxy <projektname>`
6. Issue-Script kopieren und Domain anpassen: `sudo cp scripts/issue-carpacity-cert.sh scripts/issue-<projektname>-cert.sh`
7. Zertifikat ausstellen: `sudo CERTBOT_EMAIL=dany.meyer@hnu.de sh scripts/issue-<projektname>-cert.sh`
8. nginx-Config anlegen (Subdomain und Containername anpassen)
9. nginx neu laden: `docker exec nginx-proxy nginx -s reload`

---

## Verantwortung

Prof. Dr.-Ing. Dany Meyer · Leitung TechLab · Hochschule Neu-Ulm

---

## Zertifikat-Erneuerung

### Aktuelle Ablaufdaten

| Zertifikat                              | Läuft ab     |
|----------------------------------------|--------------|
| `carpacity.techlab-neu-ulm.de`         | 09.09.2026   |
| `techlab-demo.techlab-neu-ulm.de`      | 16.09.2026   |

### Manuell erneuern

Das Renewal-Script erneuert alle Zertifikate die in weniger als 30 Tagen ablaufen:

```bash
cd /home/hnu/nginx_proxy
sudo sh scripts/renew-certs.sh
```

Wenn die Zertifikate noch nicht fällig sind, erscheint `Certificate not yet due for renewal` — das ist normal. nginx wird trotzdem neu geladen.

### Automatische Erneuerung (TODO)

Ein systemd-Timer für die automatische Erneuerung ist noch **nicht eingerichtet**.  
Das Script sollte zweimal täglich automatisch ausgeführt werden.

Einzurichten mit zwei Dateien:

`/etc/systemd/system/certbot-renew.service`
```ini
[Unit]
Description=Certbot Renewal

[Service]
Type=oneshot
WorkingDirectory=/home/hnu/nginx_proxy
ExecStart=/bin/sh scripts/renew-certs.sh
```

`/etc/systemd/system/certbot-renew.timer`
```ini
[Unit]
Description=Certbot Renewal Timer

[Timer]
OnCalendar=*-*-* 03:00,15:00
RandomizedDelaySec=1h
Persistent=true

[Install]
WantedBy=timers.target
```

Aktivieren:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now certbot-renew.timer
sudo systemctl list-timers | grep certbot
```
