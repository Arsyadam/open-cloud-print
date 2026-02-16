const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage } = require('electron');
const path = require('path');
const Store = require('electron-store');
const io = require('socket.io-client');
const fs = require('fs');

// Store will be initialized after app is ready
let store;

let mainWindow;
let tray;
let socket;
let isQuitting = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    show: false, // Start hidden
    icon: path.join(__dirname, '..', 'assets', 'icon.png'), // Need an icon
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    },
    autoHideMenuBar: true
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
    return false;
  });
}

function createTray() {
  const iconPath = path.join(__dirname, '..', 'assets', 'icon.png'); // Ensure this exists
  // For now use a simple generated icon if not exists, but better to have one.
  // We'll trust the user has an icon or we'll fallback. 
  
  tray = new Tray(iconPath);
  
  const contextMenu = Menu.buildFromTemplate([
    { 
      label: 'Open Settings', 
      click: () => mainWindow.show() 
    },
    { 
      label: 'Status: ' + (socket && socket.connected ? 'Connected' : 'Disconnected'), 
      enabled: false,
      id: 'status'
    },
    { type: 'separator' },
    { 
      label: 'Quit', 
      click: () => {
        isQuitting = true;
        app.quit();
      } 
    }
  ]);

  tray.setToolTip('Print Client');
  tray.setContextMenu(contextMenu);

  tray.on('click', () => {
    mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
  });
}

// --- Socket Logic ---

const { execFile } = require('child_process');
const os = require('os');

function connectSocket() {
  const config = store.store;
  if (!config.serverUrl) return;

  if (socket) {
    socket.disconnect();
    socket.removeAllListeners();
  }

  socket = io(config.serverUrl, {
      reconnection: true,
      query: {
         clientType: 'desktop'
      }
  });

  socket.on('connect', () => {
    updateTrayStatus('Connected');
    sendToWindow('status-update', 'Connected');
    
    socket.emit('register', {
      printerId: config.printerId,
      name: config.printerName,
      location: config.location
    });
  });

  socket.on('disconnect', () => {
    updateTrayStatus('Disconnected');
    sendToWindow('status-update', 'Disconnected');
  });

  socket.on('print-job', async (job) => {
    sendToWindow('log', `Received print job #${job.jobId}`);
    
    try {
       // Create temp file
       const tempFilePath = path.join(os.tmpdir(), `print-${job.jobId}.raw`);

       let dataToIsolate = job.data;
       
       // GOLDEN TEST MODE
       if (dataToIsolate === 'TRIGGER_GOLDEN_TEST') {
           console.log(`[${new Date().toLocaleString()}] *** GOLDEN TEST MODE ACTIVATED ***`);
           sendToWindow('log', 'GOLDEN TEST MODE ACTIVATED - Writing proven content');
           dataToIsolate = [
               'SIZE 40 mm, 30 mm',
               'GAP 3 mm, 0 mm',
               'DIRECTION 1',
               'CLS',
               'TEXT 20,20,"3",0,1,1,"GOLDEN TEST OK"',
               'BARCODE 20,60,"128",50,1,0,2,2,"999999"',
               'PRINT 1,1',
               ''
           ].join('\r\n');
       } else {
           // Normal Printing Path
           if (typeof dataToIsolate === 'string') {
               // Enhanced TSPL Detection
               if (/^(SIZE|CLS|TEXT|BARCODE|GAP|DIRECTION)/m.test(dataToIsolate)) {
                   console.log(`[${new Date().toLocaleString()}] Detected TSPL commands. Normalizing...`);
                   sendToWindow('log', 'TSPL detected. Auto-correcting format.');
                   dataToIsolate = dataToIsolate.split(/\r?\n/).join('\r\n');
               }
           }
           
           if (typeof dataToIsolate !== 'string' && !Buffer.isBuffer(dataToIsolate)) {
               dataToIsolate = JSON.stringify(dataToIsolate);
           }
       }
       
       fs.writeFileSync(tempFilePath, dataToIsolate);

       // Execute RawPrinterCLI
       // In production, resources are in resources/extraResources
       let printerExe = path.join(__dirname, 'RawPrinterCLI.exe');
       
       // Handle developmental vs production paths
       if (!fs.existsSync(printerExe)) {
           // Try looking in resources path (Electron packing)
           printerExe = path.join(process.resourcesPath, 'extraResources', 'RawPrinterCLI.exe');
           
           if (!fs.existsSync(printerExe)) {
               // Fallback for dev environment not yet packed
               printerExe = path.join(__dirname, '..', 'src', 'RawPrinterCLI.exe');
           }
       }
       
        // Handle server sending 'default' or null
        const targetPrinter = (job.printer && job.printer !== 'default') ? job.printer : config.printerName;
        
        console.log(`[${new Date().toLocaleString()}] Spooling job #${job.jobId} to: ${targetPrinter}`);
        console.log(`[${new Date().toLocaleString()}] Using printer exe: ${printerExe}`);
        sendToWindow('log', `Spooling to ${targetPrinter}`);
 
        execFile(printerExe, [targetPrinter, tempFilePath], (error, stdout, stderr) => {
            // Clean up temp file (DEBUG: Commented out to inspect file)
            // try { if (fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath); } catch(e) {}
 
            if (error) {
                const errorMsg = stderr || error.message;
                console.error(`Print Error for Job #${job.jobId}:`, errorMsg);
                socket.emit('job-complete', { jobId: job.jobId, status: 'failed', error: errorMsg });
                sendToWindow('log', `Job #${job.jobId} failed: ${errorMsg}`);
            } else {
                console.log(`✓ Job #${job.jobId} completed successfully`);
                if (stdout) console.log('Output:', stdout.trim());
                socket.emit('job-complete', { jobId: job.jobId, status: 'completed' });
                sendToWindow('log', `Job #${job.jobId} completed on ${targetPrinter}`);
            }
        });

     } catch (err) {
        console.error(err);
        socket.emit('job-complete', { jobId: job.jobId, status: 'failed', error: err.message });
        sendToWindow('log', `Job #${job.jobId} failed: ${err.message}`);
     }
  });

  // Handle request for local printers list
  socket.on('get-local-printers', async (data) => {
    const { requestId } = data;
    sendToWindow('log', 'Server requested local printers list');
    
    try {
      const printers = await mainWindow.webContents.getPrintersAsync();
      const printerList = printers.map(p => ({
        name: p.name,
        displayName: p.displayName,
        description: p.description,
        status: p.status,
        isDefault: p.isDefault,
        options: p.options
      }));
      
      console.log(`[${new Date().toLocaleString()}] Found ${printers.length} local printers: ${printerList.map(p => p.name).join(', ')}`);
      
      socket.emit('local-printers-response', {
        requestId,
        printerId: config.printerId,
        printers: printerList
      });
      sendToWindow('log', `Sent ${printers.length} local printers to server`);
    } catch (err) {
      console.error('Error getting local printers:', err);
      socket.emit('local-printers-response', {
        requestId,
        printerId: config.printerId,
        printers: [],
        error: err.message
      });
    }
  });
}

function updateTrayStatus(status) {
  if (tray) {
    const contextMenu = Menu.buildFromTemplate([
      { label: 'Open Settings', click: () => mainWindow.show() },
      { label: 'Status: ' + status, enabled: false },
      { type: 'separator' },
      { label: 'Quit', click: () => { isQuitting = true; app.quit(); } }
    ]);
    tray.setContextMenu(contextMenu);
  }
}

function sendToWindow(channel, data) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, data);
  }
}

// --- App Lifecycle ---

app.whenReady().then(() => {
  // Initialize store after app is ready
  store = new Store({
    defaults: {
      serverUrl: 'http://localhost:3000',
      printerId: 'printer-' + Math.random().toString(36).substr(2, 9),
      printerName: 'Default Printer',
      location: 'Office',
      rawprintUrl: 'http://localhost:9100'
    }
  });
  
  // Register app as login item (Auto-start)
  app.setLoginItemSettings({
    openAtLogin: true,
    path: process.execPath,
    args: [
      '--process-start-args', `"--hidden"`
    ]
  });
  
  createWindow();
  createTray();
  connectSocket();
  
  // If not started hidden, show window
  if (!process.argv.includes('--hidden')) {
     mainWindow.show();
  }
});

// IPC handlers for Settings UI
ipcMain.handle('get-settings', () => {
  return store.store;
});

ipcMain.handle('get-printers', async () => {
  return await mainWindow.webContents.getPrintersAsync();
});

ipcMain.handle('save-settings', (event, newSettings) => {
  store.set(newSettings);
  connectSocket(); // Reconnect with new settings
  return true;
});

ipcMain.handle('get-status', () => {
    return socket && socket.connected ? 'Connected' : 'Disconnected';
});
