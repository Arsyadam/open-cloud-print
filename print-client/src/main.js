const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage } = require('electron');
const path = require('path');
const Store = require('electron-store');
const io = require('socket.io-client');
const fs = require('fs');

// Initialize store
const store = new Store({
  defaults: {
    serverUrl: 'http://localhost:3000',
    printerId: 'printer-' + Math.random().toString(36).substr(2, 9),
    printerName: 'Default Printer',
    location: 'Office',
    rawprintUrl: 'http://localhost:9100'
  }
});

let mainWindow;
let tray;
let socket;
let isQuitting = false;

// Register app as login item (Auto-start)
const appFolder = path.dirname(process.execPath);
const updateExe = path.resolve(appFolder, '..', 'Update.exe');
const exeName = path.basename(process.execPath);

app.setLoginItemSettings({
  openAtLogin: true,
  path: process.execPath,
  args: [
    '--process-start-args', `"--hidden"`
  ]
});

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
       // Ensure data is string or buffer. If object, JSON stringify it? 
       // The server usually sends raw string for ZPL. 
       let data = job.data;
       if (typeof data !== 'string' && !Buffer.isBuffer(data)) {
           data = JSON.stringify(data);
       }
       
       fs.writeFileSync(tempFilePath, data);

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
       
       console.log('Using printer exe:', printerExe);
       sendToWindow('log', `Spooling to ${config.printerName}`);

       execFile(printerExe, [config.printerName, tempFilePath], (error, stdout, stderr) => {
           // Clean up temp file
           try { fs.unlinkSync(tempFilePath); } catch(e) {}

           if (error) {
               console.error('Print Error:', stderr);
               socket.emit('job-complete', { jobId: job.jobId, status: 'failed', error: stderr || error.message });
               sendToWindow('log', `Job #${job.jobId} failed: ${stderr}`);
           } else {
               console.log('Print Success:', stdout);
               socket.emit('job-complete', { jobId: job.jobId, status: 'completed' });
               sendToWindow('log', `Job #${job.jobId} completed`);
           }
       });

    } catch (err) {
       console.error(err);
       socket.emit('job-complete', { jobId: job.jobId, status: 'failed', error: err.message });
       sendToWindow('log', `Job #${job.jobId} failed: ${err.message}`);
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

ipcMain.handle('save-settings', (event, newSettings) => {
  store.set(newSettings);
  connectSocket(); // Reconnect with new settings
  return true;
});

ipcMain.handle('get-status', () => {
    return socket && socket.connected ? 'Connected' : 'Disconnected';
});
