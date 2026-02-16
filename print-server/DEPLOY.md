# Deploying Print Server to Ubuntu

This guide assumes you have a fresh Ubuntu server.

## 1. Prerequisites

Update system and install Node.js (v18+ recommended):

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install curl
sudo apt install curl -y

# Install Node.js 18.x
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Verify installation
node -v
npm -v
```

## 2. Install Process Manager (PM2)

PM2 is used to keep your application running in the background and restart it if it crashes.

```bash
sudo npm install -g pm2
```

## 3. Upload Code

You can use `scp`, `rsync`, or `git` to get your `print-server` code to the server.
Example using git:

```bash
# Clone your repository (or upload files manually)
git clone <your-repo-url>
cd print/print-server
```

## 4. Setup & Install Dependencies

```bash
# Navigate to server directory
cd /path/to/print-server

# Install dependencies
npm install --production

# Run setup script to generate secure keys (optional but recommended)
npm run setup
```

## 5. Configure Environment

Create and edit the `.env` file:

```bash
cp .env .env.production
nano .env.production
```

Edit the file with your production settings:

```env
PORT=3000
NODE_ENV=production
API_SECRET=your-generated-secret-key
REQUIRE_API_KEY=true
API_KEYS=your-secret-api-key-1,your-secret-api-key-2
```

## 6. Start with PM2

```bash
# Start the application
pm2 start server.js --name "print-server"

# Save the process list to respawn on reboot
pm2 save

# Generate startup script and run the command it gives you
pm2 startup
```

## 7. Setup Nginx with SSL (Recommended)

To access via `https://print-hub.yumindo.net`, you need Nginx and Certbot.

```bash
# Install Nginx
sudo apt install nginx -y

# Install Certbot
sudo apt install certbot python3-certbot-nginx -y
```

Create Nginx configuration:

```bash
sudo nano /etc/nginx/sites-available/print-server
```

Paste this configuration (replace `print-hub.yumindo.net` with your domain):

```nginx
server {
    server_name print-hub.yumindo.net;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Enable the site:

```bash
sudo ln -s /etc/nginx/sites-available/print-server /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

## 8. Setup SSL (HTTPS)

```bash
sudo certbot --nginx -d print-hub.yumindo.net
```

Follow the prompts to enable HTTPS.

## 9. Maintenance

- **View Logs:** `pm2 logs print-server`
- **Restart:** `pm2 restart print-server`
- **Stop:** `pm2 stop print-server`
