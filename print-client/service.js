const io = require('socket.io-client');
const express = require('express');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile, exec } = require('child_process');

// Load config
const configPath = path.join(__dirname, 'config.json');

let config;
function loadConfig() {
  try {
    config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    return config;
  } catch (error) {
    // Return defaults if config doesn't exist
    return {
      serverUrl: 'http://localhost:3000',
      printerId: 'printer-' + Math.random().toString(36).substr(2, 9),
      printerName: 'Default Printer',
      location: 'Office',
      webPort: 9100
    };
  }
}

function saveConfig(newConfig) {
  fs.writeFileSync(configPath, JSON.stringify(newConfig, null, 2));
  config = newConfig;
}

config = loadConfig();

// Save config if it doesn't exist
if (!fs.existsSync(configPath)) {
  saveConfig(config);
  console.log('✓ Created default config.json');
}

const SERVER_URL = config.serverUrl;
const PRINTER_ID = config.printerId;
const PRINTER_NAME = config.printerName;
const LOCATION = config.location;
const WEB_PORT = config.webPort || 9100;

console.log('='.repeat(60));
console.log('Remote Print Client Service v2.0');
console.log('='.repeat(60));
console.log(`Printer ID   : ${PRINTER_ID}`);
console.log(`Printer Name : ${PRINTER_NAME}`);
console.log(`Location     : ${LOCATION}`);
console.log(`Server       : ${SERVER_URL}`);
console.log(`Web UI       : http://localhost:${WEB_PORT}`);
console.log('='.repeat(60));

// Socket connection
let socket;
let reconnectAttempts = 0;
let isConnected = false;

function connectToServer() {
  console.log('\nConnecting to server...');
  
  socket = io(SERVER_URL, {
    reconnection: true,
    reconnectionDelay: 2000,
    reconnectionDelayMax: 10000,
    reconnectionAttempts: Infinity,
    timeout: 10000,
    transports: ['websocket', 'polling']
  });

  socket.on('connect', () => {
    reconnectAttempts = 0;
    isConnected = true;
    console.log(`[${getTimestamp()}] ✓ Connected to server (${socket.id})`);
    
    // Register printer
    socket.emit('register', {
      printerId: PRINTER_ID,
      name: PRINTER_NAME,
      location: LOCATION
    });
  });

  socket.on('registered', (data) => {
    if (data.success) {
      console.log(`[${getTimestamp()}] ✓ Printer registered successfully`);
      console.log('✓ Ready to receive print jobs');
      console.log('-'.repeat(60));
    }
  });

  socket.on('disconnect', (reason) => {
    isConnected = false;
    console.log(`[${getTimestamp()}] ✗ Disconnected: ${reason}`);
  });

  socket.on('connect_error', (error) => {
    reconnectAttempts++;
    isConnected = false;
    if (reconnectAttempts === 1) {
      console.error(`[${getTimestamp()}] ✗ Connection error: ${error.message}`);
    }
    if (reconnectAttempts % 5 === 0) {
      console.log(`[${getTimestamp()}] Still trying to reconnect... (attempt ${reconnectAttempts})`);
    }
  });

  socket.on('reconnect', (attemptNumber) => {
    console.log(`[${getTimestamp()}] ✓ Reconnected after ${attemptNumber} attempts`);
  });

  // Handle print jobs
  socket.on('print-job', async (job) => {
    const timestamp = getTimestamp();
    console.log(`[${timestamp}] 📄 Received print job #${job.jobId}`);
    
    try {
      // Validate data
      if (!job.data) {
        throw new Error('No print data received');
      }

      // Handle server sending 'default' or null
      const targetPrinter = (job.printer && job.printer !== 'default') ? job.printer : PRINTER_NAME;

      console.log(`[${getTimestamp()}]    Printer: ${targetPrinter}`);
      console.log(`[${getTimestamp()}]    Data size: ${job.data.length} bytes`);

      // Create temp file
      const tempFilePath = path.join(os.tmpdir(), `print-${job.jobId}.raw`);
      
      let dataToIsolate = job.data;
      
      // GOLDEN TEST MODE
      if (dataToIsolate === 'TRIGGER_GOLDEN_TEST') {
          console.log(`[${getTimestamp()}]    *** GOLDEN TEST MODE ACTIVATED ***`);
          const goldenContent = [
            'SIZE 40 mm, 30 mm',
            'GAP 3 mm, 0 mm',
            'DIRECTION 1',
            'CLS',
            'TEXT 20,20,"3",0,1,1,"GOLDEN TEST OK"',
            'BARCODE 20,60,"128",50,1,0,2,2,"999999"',
            'PRINT 1,1',
            ''
          ].join('\r\n');
          fs.writeFileSync(tempFilePath, goldenContent); // Write string
          console.log(`[${getTimestamp()}]    Wrote verified golden content.`);
      } else {
          // Normal Printing Path
          if (typeof dataToIsolate === 'string') {
              // Enhanced TSPL Detection (SIZE, CLS, or TEXT commands)
              if (/^(SIZE|CLS|TEXT|BARCODE|GAP|DIRECTION)/m.test(dataToIsolate)) {
                  console.log(`[${getTimestamp()}]    Detected TSPL commands. Normalizing line endings to CRLF...`);
                  // Split by any newline sequence and rejoin with CRLF
                  dataToIsolate = dataToIsolate.split(/\r?\n/).join('\r\n');
              }
          }

          if (typeof dataToIsolate !== 'string' && !Buffer.isBuffer(dataToIsolate)) {
            dataToIsolate = JSON.stringify(dataToIsolate);
          }
          fs.writeFileSync(tempFilePath, dataToIsolate);
      }
        const stats = fs.statSync(tempFilePath);
        console.log(`[${getTimestamp()}]    Temp File: ${tempFilePath} (${stats.size} bytes)`);
        
        // Debug Hex Dump
        try {
            const fd = fs.openSync(tempFilePath, 'r');
            const buffer = Buffer.alloc(Math.min(100, stats.size));
            const bytesRead = fs.readSync(fd, buffer, 0, buffer.length, 0);
            fs.closeSync(fd);
            console.log(`[${getTimestamp()}]    Hex Preview: ${buffer.slice(0, bytesRead).toString('hex').match(/../g).join(' ')}`);
            console.log(`[${getTimestamp()}]    ASCII Preview: ${JSON.stringify(buffer.slice(0, bytesRead).toString())}`);
        } catch (dbgErr) { console.error('Debug read error:', dbgErr); }

    } catch (e) {
      console.error(`[${getTimestamp()}]    Error writing temp file:`, e.message);
    }

    // Execute RawPrinterCLI
    let printerExe = path.join(__dirname, 'RawPrinterCLI.exe');
    // ... paths check ...
    if (!fs.existsSync(printerExe)) {
       printerExe = path.join(__dirname, 'src', 'RawPrinterCLI.exe');
    }
    if (!fs.existsSync(printerExe)) {
       printerExe = path.join(__dirname, 'RawPrint', 'RawPrinterCLI.exe');
    }

    if (!fs.existsSync(printerExe)) {
      // Non-fatal error for the service, but fails the job
      console.error(`[${getTimestamp()}] RawPrinterCLI.exe not found`);
      socket.emit('job-complete', {
        jobId: job.jobId,
        status: 'failed',
        error: 'RawPrinterCLI.exe not found'
      });
      return;
    }

    console.log(`[${getTimestamp()}]    Using: ${printerExe}`);
    console.log(`[${getTimestamp()}]    Executing: "${printerExe}" "${targetPrinter}" "${tempFilePath}"`);

    execFile(printerExe, [targetPrinter, tempFilePath], (error, stdout, stderr) => {
        // ... handled inside execFile ...
        // Clean up temp file
        try { if (fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath); } catch(e) {}

        if (error) {
           const errorMsg = stderr || error.message;
           console.error(`[${getTimestamp()}] ✗ Print Error:`, errorMsg);
           socket.emit('job-complete', { jobId: job.jobId, status: 'failed', error: errorMsg });
        } else {
           console.log(`[${getTimestamp()}] ✓ Print job #${job.jobId} completed successfully`);
           socket.emit('job-complete', { jobId: job.jobId, status: 'completed' });
        }
        console.log('-'.repeat(60));
    });
  });

  // Handle request for local printers list
  socket.on('get-local-printers', async (data) => {
    const { requestId } = data;
    const timestamp = getTimestamp();
    console.log(`[${timestamp}] 🔍 Server requested local printers list`);
    
    try {
      // Use powershell to get printers on Windows
      exec('powershell -Command "Get-Printer | Select-Object Name, PrinterStatus, IsDefault | ConvertTo-Json"', (err, stdout) => {
        let printers = [];
        if (!err && stdout) {
          try {
            const result = JSON.parse(stdout);
            const printerArray = Array.isArray(result) ? result : (result ? [result] : []);
            
            printers = printerArray.map(p => ({
              name: p.Name,
              displayName: p.Name,
              isDefault: p.IsDefault === true || p.IsDefault === 'True'
            }));
          } catch (e) {
            console.error(`[${getTimestamp()}] ✗ Error parsing printer list:`, e.message);
          }
        } else if (err) {
          console.error(`[${getTimestamp()}] ✗ Powershell error:`, err.message);
        }
        
        socket.emit('local-printers-response', {
          requestId,
          printerId: PRINTER_ID,
          printers
        });
        console.log(`[${getTimestamp()}] ✓ Sent ${printers.length} local printers to server`);
      });
    } catch (err) {
      console.error(`[${getTimestamp()}] ✗ Error getting printers:`, err.message);
      socket.emit('local-printers-response', {
        requestId,
        printerId: PRINTER_ID,
        printers: [],
        error: err.message
      });
    }
  });

  // Ping-pong for keep-alive
  setInterval(() => {
    if (socket && socket.connected) {
      socket.emit('ping');
    }
  }, 30000);
}

function getTimestamp() {
  return new Date().toLocaleString('id-ID', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
}

// Web UI for settings
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'web')));

// API endpoints
app.get('/api/status', (req, res) => {
  res.json({
    connected: isConnected,
    config: {
      printerId: PRINTER_ID,
      printerName: PRINTER_NAME,
      location: LOCATION,
      serverUrl: SERVER_URL
    },
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

app.get('/api/config', (req, res) => {
  res.json(config);
});

app.post('/api/config', (req, res) => {
  try {
    const newConfig = { ...config, ...req.body };
    saveConfig(newConfig);
    
    // Reconnect with new settings
    if (socket) {
      socket.disconnect();
    }
    setTimeout(() => {
      connectToServer();
    }, 1000);
    
    res.json({ success: true, message: 'Configuration saved. Reconnecting...' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(WEB_PORT, () => {
  console.log(`\n✓ Web UI running on http://localhost:${WEB_PORT}`);
  console.log('-'.repeat(60));
});

// Graceful shutdown
function shutdown(signal) {
  console.log(`\n[${getTimestamp()}] Received ${signal}, shutting down gracefully...`);
  
  if (socket) {
    socket.disconnect();
  }
  
  setTimeout(() => {
    console.log('✓ Shutdown complete');
    process.exit(0);
  }, 1000);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// Handle uncaught errors
process.on('uncaughtException', (error) => {
  console.error(`[${getTimestamp()}] Uncaught Exception:`, error);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error(`[${getTimestamp()}] Unhandled Rejection:`, reason);
});

// Start
connectToServer();
