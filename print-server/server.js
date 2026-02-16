const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const app = express();

// Security configuration
const API_SECRET = process.env.API_SECRET || 'change-this-secret-key';
const REQUIRE_API_KEY = process.env.REQUIRE_API_KEY === 'true';
const API_KEYS = process.env.API_KEYS ? process.env.API_KEYS.split(',') : [];

if (API_SECRET === 'change-this-secret-key' || API_SECRET === 'your-secret-key-here-change-this-in-production') {
  console.warn('⚠️  WARNING: Using default API_SECRET! Run "npm run setup" to generate secure keys.');
}

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.'
});

const printLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 30, // limit each IP to 30 print requests per minute
  message: 'Too many print requests, please slow down.'
});

const path = require('path');

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Serve static files for landing/demo
app.get('/demo', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'print-demo.html'));
});

app.use('/api/', limiter);

const server = http.createServer(app);
const io = new Server(server, {
  cors: { 
    origin: '*',
    methods: ['GET', 'POST']
  },
  maxHttpBufferSize: 50 * 1024 * 1024 // 50MB
});

// Database setup
const db = new sqlite3.Database('./database.db', (err) => {
  if (err) console.error('Database error:', err);
  else console.log('✓ Database connected');
});

// Initialize database tables
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS printers (
    id TEXT PRIMARY KEY, 
    name TEXT, 
    location TEXT, 
    status TEXT, 
    last_seen DATETIME,
    token TEXT
  )`);
  
  db.run(`CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, 
    printer_id TEXT, 
    printer_name TEXT, 
    data TEXT, 
    status TEXT, 
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP, 
    completed_at DATETIME, 
    error_message TEXT,
    api_key TEXT
  )`);
  
  db.run(`CREATE TABLE IF NOT EXISTS api_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    endpoint TEXT,
    method TEXT,
    api_key TEXT,
    ip_address TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
});

// In-memory store for active printer connections
const activePrinters = new Map();

// Middleware: API Key validation
function validateApiKey(req, res, next) {
  if (!REQUIRE_API_KEY) {
    return next();
  }

  const apiKey = req.headers['x-api-key'] || req.query.apiKey;
  
  if (!apiKey) {
    return res.status(401).json({ 
      error: 'API key required',
      message: 'Please provide X-API-Key header or apiKey query parameter'
    });
  }

  if (!API_KEYS.includes(apiKey)) {
    // Log failed attempt
    db.run(
      `INSERT INTO api_logs (endpoint, method, api_key, ip_address) VALUES (?, ?, ?, ?)`,
      [req.path, req.method, apiKey, req.ip]
    );
    
    return res.status(403).json({ 
      error: 'Invalid API key',
      message: 'The provided API key is not valid'
    });
  }

  // Log successful request
  db.run(
    `INSERT INTO api_logs (endpoint, method, api_key, ip_address) VALUES (?, ?, ?, ?)`,
    [req.path, req.method, apiKey, req.ip]
  );

  req.apiKey = apiKey;
  next();
}

// Generate printer token
function generatePrinterToken(printerId) {
  return jwt.sign({ printerId, type: 'printer' }, API_SECRET, { expiresIn: '30d' });
}

// Verify printer token
function verifyPrinterToken(token) {
  try {
    return jwt.verify(token, API_SECRET);
  } catch (error) {
    return null;
  }
}

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log(`[${getTimestamp()}] Client connected: ${socket.id}`);

  // Printer registration
  socket.on('register', (data) => {
    const { printerId, name, location, token } = data;
    
    // Verify token if provided
    if (token) {
      const decoded = verifyPrinterToken(token);
      if (!decoded || decoded.printerId !== printerId) {
        socket.emit('registered', { 
          success: false, 
          error: 'Invalid token' 
        });
        return;
      }
    }
    
    // Generate new token
    const newToken = generatePrinterToken(printerId);
    
    activePrinters.set(printerId, { 
      socketId: socket.id, 
      name, 
      location,
      connectedAt: new Date()
    });
    
    db.run(
      `INSERT OR REPLACE INTO printers VALUES (?, ?, ?, 'online', CURRENT_TIMESTAMP, ?)`, 
      [printerId, name, location, newToken],
      (err) => {
        if (err) {
          console.error(`[${getTimestamp()}] Error registering printer:`, err);
          socket.emit('registered', { success: false, error: err.message });
        } else {
          socket.emit('registered', { 
            success: true, 
            token: newToken,
            message: 'Printer registered successfully. Save this token for future connections.'
          });
          console.log(`[${getTimestamp()}] ✓ Printer registered: ${printerId} (${name})`);
        }
      }
    );
  });

  // Job completion notification
  socket.on('job-complete', (data) => {
    const { jobId, status, error } = data;
    
    db.run(
      `UPDATE jobs SET status = ?, completed_at = CURRENT_TIMESTAMP, error_message = ? WHERE id = ?`, 
      [status, error || null, jobId],
      (err) => {
        if (err) {
          console.error(`[${getTimestamp()}] Error updating job ${jobId}:`, err);
        } else {
          console.log(`[${getTimestamp()}] Job #${jobId} marked as ${status}`);
        }
      }
    );
  });

  // Ping-pong for keep-alive
  socket.on('ping', () => {
    socket.emit('pong');
  });

  // Get local printers list from client
  socket.on('local-printers-response', (data) => {
    const { requestId, printers } = data;
    const printerIdToEmit = data.printerId || findPrinterIdBySocket(socket.id);
    
    console.log(`[${getTimestamp()}] Received ${printers ? printers.length : 0} local printers from ${printerIdToEmit} (Request: ${requestId})`);
    
    // Emit to all connected web clients
    io.emit('local-printers-list', { 
      printerId: printerIdToEmit,
      requestId,
      printers 
    });
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`[${getTimestamp()}] Client disconnected: ${socket.id}`);
    
    for (let [id, printer] of activePrinters.entries()) {
      if (printer.socketId === socket.id) {
        activePrinters.delete(id);
        db.run(
          `UPDATE printers SET status = 'offline', last_seen = CURRENT_TIMESTAMP WHERE id = ?`, 
          [id],
          (err) => {
            if (!err) {
              console.log(`[${getTimestamp()}] Printer ${id} marked offline`);
            }
          }
        );
      }
    }
  });
});

// REST API Endpoints

// Root endpoint
app.get('/', (req, res) => {
  res.json({ 
    status: 'ok',
    message: 'Print Hub Server v1.0',
    endpoints: {
      health: '/health',
      printers: '/api/printers',
      print: '/api/print',
      jobs: '/api/jobs'
    }
  });
});

// Health check (no auth required)
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    printers: activePrinters.size,
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    auth: REQUIRE_API_KEY ? 'enabled' : 'disabled'
  });
});

// Get all printers
app.get('/api/printers', validateApiKey, (req, res) => {
  db.all(`SELECT id, name, location, status, last_seen FROM printers ORDER BY last_seen DESC`, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    const printers = rows.map(printer => ({
      ...printer,
      online: activePrinters.has(printer.id)
    }));
    
    res.json(printers);
  });
});

// Get printer by ID
app.get('/api/printers/:id', validateApiKey, (req, res) => {
  const { id } = req.params;
  
  db.get(`SELECT id, name, location, status, last_seen FROM printers WHERE id = ?`, [id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    if (!row) {
      return res.status(404).json({ error: 'Printer not found' });
    }
    
    res.json({
      ...row,
      online: activePrinters.has(id)
    });
  });
});

// Serve static files for landing/demo
app.get('/demo', (req, res) => {
  const path = require('path');
  res.sendFile(path.join(__dirname, '..', 'print-demo.html'));
});

// Request local printers list from a specific client
app.get('/api/printers/:id/local', validateApiKey, (req, res) => {
  const { id } = req.params;
  
  if (!activePrinters.has(id)) {
    return res.status(404).json({ 
      error: 'Printer offline or not found',
      printerId: id 
    });
  }
  
  const requestId = Math.random().toString(36).substr(2, 9);
  const printerSocket = activePrinters.get(id);
  
  // Send request to client
  io.to(printerSocket.socketId).emit('get-local-printers', { requestId });
  
  res.json({ 
    success: true,
    requestId,
    message: 'Request sent to client. Listen to socket event "local-printers-list" for response.'
  });
});

// Send print job
app.post('/api/print', printLimiter, validateApiKey, (req, res) => {
  const { printerId, printer, data } = req.body;
  
  if (!printerId || !data) {
    return res.status(400).json({ 
      error: 'Missing required fields: printerId, data' 
    });
  }
  
  if (!activePrinters.has(printerId)) {
    return res.status(404).json({ 
      error: 'Selected client is offline or not found',
      printerId 
    });
  }

  // Save to DB and emit to socket
  db.run(
    `INSERT INTO jobs (printer_id, printer_name, data, status, api_key) VALUES (?, ?, ?, 'pending', ?)`,
    [printerId, printer || 'default', typeof data === 'string' ? data : JSON.stringify(data), req.apiKey || 'demo'], 
    function(err) {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      
      // LOG DATA FOR DEBUGGING
      console.log(`[${getTimestamp()}] Received Job Data (${typeof data}):`, JSON.stringify(data).substring(0, 100));
      
      const jobId = this.lastID;
      const printerSocket = activePrinters.get(printerId);
      
      io.to(printerSocket.socketId).emit('print-job', { 
        jobId, 
        printer: printer || null, 
        data 
      });
      
      console.log(`[${getTimestamp()}] Print job #${jobId} sent to client ${printerId}` + (printer ? ` target: ${printer}` : ''));
      
      res.json({ 
        success: true, 
        jobId,
        message: `Job #${jobId} sent successfully` + (printer ? ` to ${printer}` : ''),
        status: 'pending'
      });
    }
  );
});

// Get all jobs
app.get('/api/jobs', validateApiKey, (req, res) => {
  const { status, printerId, limit = 100 } = req.query;
  
  let query = 'SELECT id, printer_id, printer_name, status, created_at, completed_at, error_message FROM jobs WHERE 1=1';
  const params = [];
  
  if (status) {
    query += ' AND status = ?';
    params.push(status);
  }
  
  if (printerId) {
    query += ' AND printer_id = ?';
    params.push(printerId);
  }
  
  query += ' ORDER BY created_at DESC LIMIT ?';
  params.push(parseInt(limit));
  
  db.all(query, params, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(rows);
  });
});

// Get job by ID
app.get('/api/jobs/:id', validateApiKey, (req, res) => {
  const { id } = req.params;
  
  db.get(`SELECT id, printer_id, printer_name, status, created_at, completed_at, error_message FROM jobs WHERE id = ?`, [id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    if (!row) {
      return res.status(404).json({ error: 'Job not found' });
    }
    
    res.json(row);
  });
});

// Delete old jobs (cleanup)
app.delete('/api/jobs/cleanup', validateApiKey, (req, res) => {
  const { days = 30 } = req.query;
  
  db.run(
    `DELETE FROM jobs WHERE created_at < datetime('now', '-' || ? || ' days')`,
    [days],
    function(err) {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      
      res.json({ 
        success: true, 
        deleted: this.changes,
        message: `Deleted jobs older than ${days} days`
      });
    }
  );
});

// Get API logs (admin only)
app.get('/api/logs', validateApiKey, (req, res) => {
  const { limit = 100 } = req.query;
  
  db.all(
    `SELECT * FROM api_logs ORDER BY created_at DESC LIMIT ?`,
    [parseInt(limit)],
    (err, rows) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json(rows);
    }
  );
});

// Utility functions
function findPrinterIdBySocket(socketId) {
  for (let [id, printer] of activePrinters.entries()) {
    if (printer.socketId === socketId) {
      return id;
    }
  }
  return null;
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

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, closing server...');
  server.close(() => {
    db.close();
    console.log('Server closed');
    process.exit(0);
  });
});

// Start server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('='.repeat(60));
  console.log('Remote Print Server v1.0');
  console.log('='.repeat(60));
  console.log(`Server running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`API Authentication: ${REQUIRE_API_KEY ? 'ENABLED' : 'DISABLED'}`);
  if (REQUIRE_API_KEY) {
    console.log(`Active API Keys: ${API_KEYS.length}`);
  }
  console.log('='.repeat(60));
});
