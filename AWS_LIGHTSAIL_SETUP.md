# AWS Lightsail Setup Guide (\$5/month Ubuntu Server)

This project runs on **both** Vercel (using Upstash Redis) and **AWS Lightsail / any Ubuntu VPS** (using the built-in `server.js` and `data/store.json` local database).

---

## 1. Create the Lightsail Server
1. Open [AWS Lightsail](https://lightsail.aws.amazon.com/) -> **Create instance**.
2. **Region**: Singapore (`ap-southeast-1`).
3. **Platform**: Linux/Unix -> **OS Only** -> **Ubuntu 24.04 LTS**.
4. **Plan**: **\$5/month** (512 MB RAM, 20 GB SSD, 1 TB Transfer).
5. In **Networking**, attach a **Static IP** and allow ports **80 (HTTP)** and **443 (HTTPS)**.

---

## 2. First-Time Server Setup (Run once via Lightsail Browser SSH)

```bash
# 1. Add 1 GB swap memory (helps 512 MB RAM run 2-3 apps smoothly)
sudo fallocate -l 1G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 2. Install Node.js 22, Nginx, Git, and PM2
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt update && sudo apt install -y nodejs nginx git certbot python3-certbot-nginx
sudo npm install -g pm2
```

---

## 3. Deploy a Client Shop Folder

For each client shop (e.g. `shop1` on port `3001`, `shop2` on port `3002`):

```bash
sudo mkdir -p /var/www/shop1
sudo chown -R $USER:$USER /var/www/shop1
git clone https://github.com/rith-shess/mini_appBOT.git /var/www/shop1
cd /var/www/shop1
npm install
npm run build
```

Create `/var/www/shop1/.env` with that client's private values:

```env
PORT=3001
TELEGRAM_BOT_TOKEN=YOUR_BOT_TOKEN_HERE
TELEGRAM_SALES_CHAT_ID=YOUR_FALLBACK_CHAT_ID
TELEGRAM_WEBHOOK_SECRET=ANY_RANDOM_32_CHAR_SECRET
ADMIN_PASSWORD=YOUR_ADMIN_PASSWORD_MIN_8_CHARS
```

*(Optional) Restore your existing backup into `data/store.json`:*
```bash
node scripts/restore-backup.mjs /path/to/shop-backup-YYYY-MM-DD.json
```

Start the app with PM2:
```bash
pm2 start server.js --name shop1
pm2 save
pm2 startup
```

---

## 4. Connect Domain & HTTPS (Nginx)

Create `/etc/nginx/sites-available/shop1`:
```nginx
server {
    listen 80;
    server_name shop1.yourdomain.com;
    client_max_body_size 16M;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Enable & add free SSL:
```bash
sudo ln -s /etc/nginx/sites-available/shop1 /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d shop1.yourdomain.com
```

Finally, register the Telegram webhook:
```bash
curl -F "url=https://shop1.yourdomain.com/api/webhook" \
     -F "secret_token=YOUR_TELEGRAM_WEBHOOK_SECRET" \
     "https://api.telegram.org/botYOUR_BOT_TOKEN_HERE/setWebhook"
```
