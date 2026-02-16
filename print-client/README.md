# Remote Print Client - Windows

WebSocket-based print client untuk sistem remote printing.

## Prerequisites

- **Node.js** v18 atau v20 LTS ([Download](https://nodejs.org/))
- **RawPrint** service untuk komunikasi dengan printer thermal
- Windows 7/10/11

## Quick Start

### 1. Install Dependencies

```cmd
npm install
```

### 2. Configure

Edit `config.json`:

```json
{
  "serverUrl": "https://print-hub.yumindo.net",
  "printerId": "printer-001",
  "printerName": "Thermal Printer Cabang Malang",
  "location": "Malang",
  "rawprintUrl": "http://localhost:9100"
}
```

**Ganti:**
- `printerId` - Unique ID per printer (harus beda tiap device)
- `printerName` - Nama printer yang mudah dikenali
- `location` - Lokasi printer

### 3. Test (Development Mode)

```cmd
npm start
```

Expected output:

```
============================================================
Remote Print Client v1.0
============================================================
Printer ID   : printer-001
Printer Name : Thermal Printer Cabang Malang
Location     : Malang
Server       : https://print-hub.yumindo.net
RawPrint URL : http://localhost:9100
============================================================
✓ RawPrint service detected

Connecting to server...
[15/02/2025, 14:30:45] ✓ Connected to server (abc123xyz)
[15/02/2025, 14:30:45] ✓ Printer registered successfully
✓ Ready to receive print jobs
------------------------------------------------------------
```

Press `Ctrl+C` to stop.

### 4. Install as Windows Service

**Run Command Prompt as Administrator:**

```cmd
npm run install-service
```

### 5. Manage Service

**Start:**
```cmd
net start "Remote Print Client"
```

**Stop:**
```cmd
net stop "Remote Print Client"
```

**Restart:**
```cmd
net stop "Remote Print Client"
net start "Remote Print Client"
```

**Uninstall:**
```cmd
npm run uninstall-service
```

## Configuration Changes

Untuk mengubah konfigurasi:

1. Stop service:
   ```cmd
   net stop "Remote Print Client"
   ```

2. Edit `config.json`

3. Start service:
   ```cmd
   net start "Remote Print Client"
   ```

## Troubleshooting

### Service tidak start

Check logs:
```cmd
type daemon\"Remote Print Client.err.log"
```

### Connection timeout

1. Check server:
   ```cmd
   curl https://print-hub.yumindo.net/health
   ```

2. Check firewall tidak block Node.js

### RawPrint not detected

1. Check RawPrint service:
   ```cmd
   sc query "RAW Print"
   ```

2. Restart RawPrint:
   ```cmd
   net stop "RAW Print"
   net start "RAW Print"
   ```

## Logs Location

Service logs tersimpan di folder `daemon`:
- `Remote Print Client.out.log` - Output logs
- `Remote Print Client.err.log` - Error logs

## API Test

Test print job dari server:

```bash
curl -X POST https://print-hub.yumindo.net/api/print \
  -H "Content-Type: application/json" \
  -d '{
    "printerId": "printer-001",
    "printer": "YourPrinterName",
    "data": "Test print from API"
  }'
```

## License

MIT
