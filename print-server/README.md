# Remote Print Server

**Production-ready** WebSocket-based remote printing server dengan REST API, JWT authentication, dan comprehensive security.

---

## 🔒 Security Features

- ✅ **JWT Authentication** - Secure printer registration
- ✅ **API Key Protection** - Protect all endpoints
- ✅ **Rate Limiting** - Prevent abuse
- ✅ **Request Logging** - Track all API usage
- ✅ **CORS Configuration** - Control access
- ✅ **Environment Variables** - Secure configuration

---

## 🚀 Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Run Setup Wizard

```bash
npm run setup
```

This will:
- Generate secure API secret (256-bit)
- Create 3 API keys
- Configure port and settings
- Save to `.env` file

**Output example:**
```
============================================================
Setup Complete!
============================================================

Your API Keys (save these securely):

  API Key 1: a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6
  API Key 2: q1r2s3t4u5v6w7x8y9z0a1b2c3d4e5f6
  API Key 3: g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2

Configuration:
  Port: 3000
  API Authentication: Enabled
```

### 3. Start Server

**Development:**
```bash
npm run dev
```

**Production:**
```bash
npm start
```

---

## 📋 Configuration

### Environment Variables (.env)

```env
# Server
PORT=3000
NODE_ENV=production

# Security - NEVER commit this to git!
API_SECRET=your-generated-secret-here

# API Protection
REQUIRE_API_KEY=true
API_KEYS=key1,key2,key3
```

### Generate Secure Secret

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 🔌 API Reference

### Authentication

All endpoints (except `/health`) require API key:

**Header:**
```
X-API-Key: your-api-key
```

**Query Parameter:**
```
?apiKey=your-api-key
```

### Endpoints

#### Health Check (No Auth)

```http
GET /health
```

**Response:**
```json
{
  "status": "ok",
  "printers": 2,
  "timestamp": "2026-02-16T02:00:00.000Z",
  "version": "1.0.0",
  "auth": "enabled"
}
```

#### List Printers

```http
GET /api/printers
X-API-Key: your-api-key
```

**Response:**
```json
[
  {
    "id": "printer-001",
    "name": "Thermal Printer Malang",
    "location": "Malang",
    "status": "online",
    "last_seen": "2026-02-16 02:00:00",
    "online": true
  }
]
```

#### Get Printer by ID

```http
GET /api/printers/:id
X-API-Key: your-api-key
```

#### Send Print Job

```http
POST /api/print
X-API-Key: your-api-key
Content-Type: application/json

{
  "printerId": "printer-001",
  "printer": "ThermalPrinter",
  "data": "Print data here\n\n\n"
}
```

**Response:**
```json
{
  "success": true,
  "jobId": 123,
  "message": "Print job sent to printer"
}
```

**Rate Limit:** 30 requests per minute per IP

#### List Jobs

```http
GET /api/jobs?status=completed&printerId=printer-001&limit=50
X-API-Key: your-api-key
```

**Query Parameters:**
- `status` - Filter by status (pending, completed, failed)
- `printerId` - Filter by printer ID
- `limit` - Limit results (default: 100)

#### Get Job by ID

```http
GET /api/jobs/:id
X-API-Key: your-api-key
```

#### Cleanup Old Jobs

```http
DELETE /api/jobs/cleanup?days=30
X-API-Key: your-api-key
```

**Response:**
```json
{
  "success": true,
  "deleted": 15,
  "message": "Deleted jobs older than 30 days"
}
```

#### Get API Logs

```http
GET /api/logs?limit=100
X-API-Key: your-api-key
```

**Response:**
```json
[
  {
    "id": 1,
    "endpoint": "/api/print",
    "method": "POST",
    "api_key": "a1b2c3...",
    "ip_address": "192.168.1.100",
    "created_at": "2026-02-16 02:00:00"
  }
]
```

---

## 🚀 Deployment

### Deploy to VPS

#### 1. Upload Files

```bash
scp -r * user@your-vps:/root/print-server/
```

#### 2. Install Dependencies

```bash
ssh user@your-vps
cd /root/print-server
npm install --production
```

#### 3. Run Setup

```bash
npm run setup
```

#### 4. Install PM2

```bash
npm install -g pm2
pm2 start server.js --name "print-server"
pm2 save
pm2 startup
```

#### 5. Setup Nginx

```nginx
server {
    listen 80;
    server_name print.arsyadam.id;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

#### 6. Setup SSL

```bash
sudo certbot --nginx -d print.arsyadam.id
```

### Deploy to Railway

1. Connect GitHub repository
2. Add environment variables:
   - `API_SECRET` - Your generated secret
   - `REQUIRE_API_KEY` - `true`
   - `API_KEYS` - Your API keys (comma-separated)
3. Deploy automatically

### Deploy to Render

1. Connect GitHub repository
2. Set build command: `npm install`
3. Set start command: `npm start`
4. Add environment variables
5. Deploy

### Deploy to Vercel

**Note:** Limited WebSocket support. Recommended untuk VPS/Railway.

```bash
vercel
```

---

## 🔐 Security Best Practices

### 1. Secure API Secret

```bash
# Generate strong secret
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Set in .env
API_SECRET=your-generated-secret
```

### 2. Rotate API Keys Regularly

```env
# Update API_KEYS in .env
API_KEYS=new-key1,new-key2,new-key3
```

### 3. Enable HTTPS

Always use HTTPS in production:
- Use nginx/cloudflare for SSL termination
- Redirect HTTP to HTTPS
- Use WSS for WebSocket

### 4. Firewall Configuration

```bash
# Allow only necessary ports
sudo ufw allow 22    # SSH
sudo ufw allow 80    # HTTP
sudo ufw allow 443   # HTTPS
sudo ufw enable
```

### 5. Regular Updates

```bash
npm update
sudo apt update && sudo apt upgrade -y
```

### 6. Monitor Logs

```bash
# Check API logs
curl -H "X-API-Key: your-key" https://print-hub.yumindo.net/api/logs

# Check PM2 logs
pm2 logs print-server
```

---

## 📊 Monitoring

### PM2 Monitoring

```bash
pm2 status              # Check status
pm2 logs print-server   # View logs
pm2 monit               # Real-time monitoring
pm2 restart print-server # Restart
```

### Database Monitoring

```bash
# Check database size
ls -lh database.db

# Backup database
cp database.db database.backup.db

# Cleanup old jobs
curl -X DELETE -H "X-API-Key: your-key" \
  "https://print-hub.yumindo.net/api/jobs/cleanup?days=30"
```

### Health Monitoring

```bash
# Check server health
curl https://print-hub.yumindo.net/health

# Check active printers
curl -H "X-API-Key: your-key" \
  https://print-hub.yumindo.net/api/printers
```

---

## 🧪 Testing

### Run Test Script

```bash
npm test
```

### Manual Testing

```bash
# Health check
curl http://localhost:3000/health

# List printers (with API key)
curl -H "X-API-Key: your-key" \
  http://localhost:3000/api/printers

# Send print job
curl -X POST http://localhost:3000/api/print \
  -H "X-API-Key: your-key" \
  -H "Content-Type: application/json" \
  -d '{
    "printerId": "printer-001",
    "printer": "ThermalPrinter",
    "data": "Test print\n\n\n"
  }'
```

---

## 🐛 Troubleshooting

### Port Already in Use

```bash
# Find process
sudo lsof -i :3000

# Kill process
sudo kill -9 <PID>

# Or change port in .env
PORT=3001
```

### Database Locked

```bash
pm2 stop print-server
rm database.db-journal
pm2 start print-server
```

### API Key Not Working

1. Check `.env` file exists
2. Verify `REQUIRE_API_KEY=true`
3. Check API key in `API_KEYS` list
4. Restart server: `pm2 restart print-server`

### WebSocket Connection Failed

1. Check CORS settings in `server.js`
2. Verify firewall allows port 3000
3. Check nginx WebSocket configuration
4. Use WSS for HTTPS

---

## 📝 Database Schema

### Printers Table

```sql
CREATE TABLE printers (
  id TEXT PRIMARY KEY,
  name TEXT,
  location TEXT,
  status TEXT,
  last_seen DATETIME,
  token TEXT
);
```

### Jobs Table

```sql
CREATE TABLE jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  printer_id TEXT,
  printer_name TEXT,
  data TEXT,
  status TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME,
  error_message TEXT,
  api_key TEXT
);
```

### API Logs Table

```sql
CREATE TABLE api_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  endpoint TEXT,
  method TEXT,
  api_key TEXT,
  ip_address TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## 🔄 Backup & Restore

### Backup Database

```bash
# Create backup
cp database.db backups/database-$(date +%Y%m%d).db

# Automated daily backup
echo "0 2 * * * cp /root/print-server/database.db /root/backups/database-\$(date +\%Y\%m\%d).db" | crontab -
```

### Restore Database

```bash
# Stop server
pm2 stop print-server

# Restore backup
cp backups/database-20260216.db database.db

# Start server
pm2 start print-server
```

---

## 📄 License

MIT License - Free to use and modify

---

## 🤝 Support

**Issues?**
1. Check [Troubleshooting](#-troubleshooting)
2. Review [Security Best Practices](#-security-best-practices)
3. Open GitHub Issue

---

**Production-ready and secure! 🔒**
