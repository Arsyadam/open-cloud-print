const io = require('socket.io-client');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

// Load config
const configPath = path.join(__dirname, 'config.json');

let config;
try {
  config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
} catch (error) {
  console.error('✗ Error loading config.json:', error.message);
  console.log('Please create config.json file in the same directory as client.js');
  process.exit(1);
}

const SERVER_URL = config.serverUrl;
const PRINTER_ID = config.printerId;
const PRINTER_NAME = config.printerName;
const LOCATION = config.location;
const RAWPRINT_URL = config.rawprintUrl || 'http://localhost:9100';

// Validate config
if (!SERVER_URL || !PRINTER_ID || !PRINTER_NAME || !LOCATION) {
  console.error('✗ Invalid config. Required fields: serverUrl, printerId, printerName, location');
  process.exit(1);
}

console.log('='.repeat(60));
console.log('Remote Print Client v1.0');
console.log('='.repeat(60));
console.log(`Printer ID   : ${PRINTER_ID}`);
console.log(`Printer Name : ${PRINTER_NAME}`);
console.log(`Location     : ${LOCATION}`);
console.log(`Server       : ${SERVER_URL}`);
console.log(`RawPrint URL : ${RAWPRINT_URL}`);
console.log('='.repeat(60));

// Test RawPrint availability
async function checkRawPrint() {
  try {
    await axios.get(RAWPRINT_URL, { timeout: 2000 });
    console.log('✓ RawPrint service detected');
    return true;
  } catch (error) {
    console.log('⚠ Warning: RawPrint service not detected at ' + RAWPRINT_URL);
    console.log('  Make sure RawPrint is installed and running');
    return false;
  }
}

// Connect to server
let socket;
let reconnectAttempts = 0;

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
    console.log(`[${getTimestamp()}] ✗ Disconnected: ${reason}`);
  });

  socket.on('connect_error', (error) => {
    reconnectAttempts++;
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

  socket.on('reconnecting', (attemptNumber) => {
    if (attemptNumber === 1) {
      console.log(`[${getTimestamp()}] ⟳ Reconnecting...`);
    }
  });

  socket.on('reconnect_failed', () => {
    console.error(`[${getTimestamp()}] ✗ Reconnection failed`);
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

      console.log(`[${getTimestamp()}]    Printer: ${job.printer}`);
      console.log(`[${getTimestamp()}]    Data size: ${job.data.length} bytes`);

      // Forward to RawPrint
      const response = await axios.post(RAWPRINT_URL, {
        printer: job.printer,
        data: job.data
      }, {
        timeout: 15000,
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      console.log(`[${getTimestamp()}] ✓ Print job #${job.jobId} sent to printer`);
      
      // Notify server
      socket.emit('job-complete', {
        jobId: job.jobId,
        status: 'completed'
      });
      
      console.log(`[${getTimestamp()}] ✓ Job #${job.jobId} marked as completed`);
      console.log('-'.repeat(60));
      
    } catch (error) {
      console.error(`[${getTimestamp()}] ✗ Print job #${job.jobId} failed:`, error.message);
      
      // Notify server about failure
      socket.emit('job-complete', {
        jobId: job.jobId,
        status: 'failed',
        error: error.message
      });
      
      console.log('-'.repeat(60));
    }
  });

  // Ping-pong for keep-alive
  socket.on('pong', () => {
    // Server responded to ping
  });

  // Send ping every 30 seconds
  setInterval(() => {
    if (socket && socket.connected) {
      socket.emit('ping');
    }
  }, 30000);
}

// Utility function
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
(async () => {
  await checkRawPrint();
  connectToServer();
})();
