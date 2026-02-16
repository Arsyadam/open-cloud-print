# 🚀 Next.js Integration Guide - Remote Print SDK

Panduan lengkap untuk mengintegrasikan Remote Print System ke dalam aplikasi Next.js Anda.

---

## 📦 Instalasi SDK (Local Development)

Karena SDK ini belum dipublish ke NPM, gunakan salah satu cara berikut:

### Opsi 1: Copy Folder SDK
```bash
# Copy folder print-sdk ke project Next.js Anda
cp -r /path/to/print-sdk ./lib/print-sdk

# Install dependencies SDK
cd lib/print-sdk
npm install
```

### Opsi 2: NPM Link (Recommended)
```bash
# Di folder print-sdk
cd /path/to/print-sdk
npm link

# Di project Next.js Anda
npm link @arsyadam/print-sdk
```

### Opsi 3: Install dari Path Lokal
```json
// package.json
{
  "dependencies": {
    "@arsyadam/print-sdk": "file:../print-sdk"
  }
}
```

---

## 🔧 Setup Environment Variables

Buat file `.env.local` di root project Next.js:

```env
# Print Server Configuration
NEXT_PUBLIC_PRINT_SERVER_URL=http://localhost:3000
NEXT_PUBLIC_PRINT_API_KEY=your-api-key-here

# Optional: Socket.IO URL (jika berbeda dari server URL)
NEXT_PUBLIC_SOCKET_URL=http://localhost:3000
```

---

## 📁 Struktur Folder yang Disarankan

```
your-nextjs-app/
├── lib/
│   ├── print-sdk/          # SDK folder (jika copy manual)
│   └── printClient.js      # Print client instance
├── hooks/
│   └── usePrint.js         # Custom React hook
├── components/
│   └── PrintButton.jsx     # Reusable print component
└── app/
    └── api/
        └── print/
            └── route.js    # API route untuk print (optional)
```

---

## 🎯 Implementation Steps

### Step 1: Buat Print Client Instance

**File: `lib/printClient.js`**

```javascript
import PrintClient from '@arsyadam/print-sdk';

// Singleton instance
let printClient = null;

export function getPrintClient() {
  if (!printClient) {
    printClient = new PrintClient({
      serverUrl: process.env.NEXT_PUBLIC_PRINT_SERVER_URL,
      apiKey: process.env.NEXT_PUBLIC_PRINT_API_KEY,
      timeout: 30000
    });
  }
  return printClient;
}

export default getPrintClient;
```

---

### Step 2: Buat Custom Hook (Recommended)

**File: `hooks/usePrint.js`**

```javascript
'use client';

import { useState, useEffect, useCallback } from 'react';
import { getPrintClient } from '@/lib/printClient';
import io from 'socket.io-client';

export function usePrint() {
  const [printers, setPrinters] = useState([]);
  const [localPrinters, setLocalPrinters] = useState([]);
  const [selectedStation, setSelectedStation] = useState('');
  const [selectedPrinter, setSelectedPrinter] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [socket, setSocket] = useState(null);

  const client = getPrintClient();

  // Initialize Socket.IO untuk real-time updates
  useEffect(() => {
    const socketInstance = io(process.env.NEXT_PUBLIC_SOCKET_URL || process.env.NEXT_PUBLIC_PRINT_SERVER_URL);
    
    socketInstance.on('connect', () => {
      console.log('✓ Connected to print server');
    });

    socketInstance.on('local-printers-list', (data) => {
      if (data.printerId === selectedStation) {
        setLocalPrinters(data.printers || []);
        setLoading(false);
      }
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, [selectedStation]);

  // Load daftar stations (laptops/PCs)
  const loadStations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await client.getPrinters();
      setPrinters(data.filter(p => p.online));
    } catch (err) {
      setError(err.message);
      console.error('Failed to load stations:', err);
    } finally {
      setLoading(false);
    }
  }, [client]);

  // Load daftar printer fisik dari station tertentu
  const loadLocalPrinters = useCallback(async (stationId) => {
    if (!stationId) return;
    
    setLoading(true);
    setError(null);
    try {
      await client.getLocalPrinters(stationId);
      // Response akan datang via socket event 'local-printers-list'
    } catch (err) {
      setError(err.message);
      setLoading(false);
      console.error('Failed to request local printers:', err);
    }
  }, [client]);

  // Kirim print job
  const print = useCallback(async (data, options = {}) => {
    const stationId = options.stationId || selectedStation;
    const printerName = options.printerName || selectedPrinter;

    if (!stationId) {
      throw new Error('Please select a station first');
    }

    setLoading(true);
    setError(null);
    
    try {
      const result = await client.print({
        printerId: stationId,
        printer: printerName || null, // null = default printer
        data: data
      });

      // Optional: Wait for completion
      if (options.waitForCompletion) {
        const job = await client.waitForJob(result.jobId, options.timeout || 30000);
        return job;
      }

      return result;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [client, selectedStation, selectedPrinter]);

  // Check if station is online
  const isStationOnline = useCallback(async (stationId) => {
    try {
      return await client.isPrinterOnline(stationId);
    } catch (err) {
      return false;
    }
  }, [client]);

  return {
    // State
    printers,
    localPrinters,
    selectedStation,
    selectedPrinter,
    loading,
    error,
    
    // Actions
    loadStations,
    loadLocalPrinters,
    print,
    isStationOnline,
    setSelectedStation,
    setSelectedPrinter,
    
    // Utils
    client,
    socket
  };
}
```

---

### Step 3: Buat Reusable Component

**File: `components/PrintButton.jsx`**

```jsx
'use client';

import { useEffect } from 'react';
import { usePrint } from '@/hooks/usePrint';

export default function PrintButton({ 
  data, 
  onSuccess, 
  onError,
  className = '',
  children = 'Print'
}) {
  const {
    printers,
    localPrinters,
    selectedStation,
    selectedPrinter,
    loading,
    error,
    loadStations,
    loadLocalPrinters,
    print,
    setSelectedStation,
    setSelectedPrinter
  } = usePrint();

  useEffect(() => {
    loadStations();
  }, [loadStations]);

  useEffect(() => {
    if (selectedStation) {
      loadLocalPrinters(selectedStation);
    }
  }, [selectedStation, loadLocalPrinters]);

  const handlePrint = async () => {
    try {
      const result = await print(data, { waitForCompletion: true });
      onSuccess?.(result);
    } catch (err) {
      onError?.(err);
    }
  };

  return (
    <div className="space-y-4">
      {/* Station Selection */}
      <div>
        <label className="block text-sm font-medium mb-2">
          Select Station/Location
        </label>
        <select
          value={selectedStation}
          onChange={(e) => setSelectedStation(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          disabled={loading}
        >
          <option value="">Choose a station...</option>
          {printers.map(p => (
            <option key={p.id} value={p.id}>
              {p.name} - {p.location} {p.online ? '🟢' : '🔴'}
            </option>
          ))}
        </select>
      </div>

      {/* Local Printer Selection */}
      {selectedStation && (
        <div>
          <label className="block text-sm font-medium mb-2">
            Select Printer (Optional)
          </label>
          <select
            value={selectedPrinter}
            onChange={(e) => setSelectedPrinter(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            disabled={loading}
          >
            <option value="">Use default printer</option>
            {localPrinters.map(p => (
              <option key={p.name} value={p.name}>
                {p.displayName || p.name} {p.isDefault ? '(Default)' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Print Button */}
      <button
        onClick={handlePrint}
        disabled={!selectedStation || loading}
        className={`w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${className}`}
      >
        {loading ? 'Processing...' : children}
      </button>
    </div>
  );
}
```

---

### Step 4: Cara Pakai di Page/Component

**File: `app/invoice/page.jsx`**

```jsx
'use client';

import { useState } from 'react';
import PrintButton from '@/components/PrintButton';

export default function InvoicePage() {
  const [invoiceData, setInvoiceData] = useState({
    number: 'INV-001',
    customer: 'John Doe',
    items: [
      { name: 'Product A', qty: 2, price: 50000 },
      { name: 'Product B', qty: 1, price: 75000 }
    ],
    total: 175000
  });

  // Generate HTML untuk print
  const generatePrintHTML = () => {
    return `
      <html>
        <head>
          <style>
            body { 
              font-family: Arial, sans-serif; 
              max-width: 300px; 
              margin: 0 auto;
              padding: 20px;
            }
            h2 { text-align: center; margin-bottom: 20px; }
            .item { 
              display: flex; 
              justify-content: space-between; 
              margin: 10px 0;
            }
            .total { 
              border-top: 2px solid #000; 
              margin-top: 20px; 
              padding-top: 10px;
              font-weight: bold;
            }
          </style>
        </head>
        <body>
          <h2>INVOICE #${invoiceData.number}</h2>
          <p>Customer: ${invoiceData.customer}</p>
          <hr>
          ${invoiceData.items.map(item => `
            <div class="item">
              <span>${item.name} x${item.qty}</span>
              <span>Rp ${item.price.toLocaleString('id-ID')}</span>
            </div>
          `).join('')}
          <div class="total">
            <div class="item">
              <span>TOTAL</span>
              <span>Rp ${invoiceData.total.toLocaleString('id-ID')}</span>
            </div>
          </div>
          <p style="text-align: center; margin-top: 30px;">Terima Kasih!</p>
        </body>
      </html>
    `;
  };

  return (
    <div className="max-w-2xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-6">Invoice #{invoiceData.number}</h1>
      
      {/* Preview Invoice */}
      <div className="bg-white border rounded-lg p-6 mb-6">
        <p className="mb-4">Customer: {invoiceData.customer}</p>
        {invoiceData.items.map((item, i) => (
          <div key={i} className="flex justify-between mb-2">
            <span>{item.name} x{item.qty}</span>
            <span>Rp {item.price.toLocaleString('id-ID')}</span>
          </div>
        ))}
        <div className="border-t pt-4 mt-4 font-bold">
          <div className="flex justify-between">
            <span>TOTAL</span>
            <span>Rp {invoiceData.total.toLocaleString('id-ID')}</span>
          </div>
        </div>
      </div>

      {/* Print Button */}
      <PrintButton
        data={generatePrintHTML()}
        onSuccess={(result) => {
          alert(`Print job sent! Job ID: ${result.jobId}`);
        }}
        onError={(error) => {
          alert(`Print failed: ${error.message}`);
        }}
      >
        Print Invoice
      </PrintButton>
    </div>
  );
}
```

---

## 🎨 Alternative: API Route Pattern (Server-Side)

Jika Anda ingin print dari server-side (misalnya triggered by webhook atau cron job):

**File: `app/api/print/route.js`**

```javascript
import { NextResponse } from 'next/server';
import PrintClient from '@arsyadam/print-sdk';

const client = new PrintClient({
  serverUrl: process.env.NEXT_PUBLIC_PRINT_SERVER_URL,
  apiKey: process.env.NEXT_PUBLIC_PRINT_API_KEY
});

export async function POST(request) {
  try {
    const { stationId, printerName, data } = await request.json();

    if (!stationId || !data) {
      return NextResponse.json(
        { error: 'Missing required fields: stationId, data' },
        { status: 400 }
      );
    }

    const result = await client.print({
      printerId: stationId,
      printer: printerName || null,
      data: data
    });

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}
```

**Cara pakai dari client:**

```javascript
const response = await fetch('/api/print', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    stationId: 'station-123',
    printerName: 'EPSON L3110',
    data: '<h1>Hello World</h1>'
  })
});

const result = await response.json();
```

---

## 📝 Format Data yang Didukung

### 1. Plain Text
```javascript
const data = "Hello World!\nThis is a test print.\n\n\n";
```

### 2. HTML (Recommended untuk Invoice/Label)
```javascript
const data = `
  <html>
    <head>
      <style>
        body { font-family: Arial; width: 300px; }
        .bold { font-weight: bold; }
      </style>
    </head>
    <body>
      <h1>Invoice #123</h1>
      <p class="bold">Total: Rp 100.000</p>
    </body>
  </html>
`;
```

### 3. ESC/POS Commands (Thermal Printer)
```javascript
const data = 
  '\x1B\x40' +        // Initialize
  '\x1B\x61\x01' +    // Center align
  'RECEIPT\n' +
  '\x1B\x61\x00' +    // Left align
  'Item 1: Rp 10.000\n' +
  '\x1D\x56\x00';     // Cut paper
```

### 4. ZPL (Label Printer)
```javascript
const data = `^XA
  ^FO50,50^A0N,50,50^FDShipping Label^FS
  ^FO50,120^BY3^BCN,100,Y,N,N^FD123456789^FS
  ^XZ`;
```

---

## 🔍 Troubleshooting

### Error: "Cannot find module '@arsyadam/print-sdk'"
**Solusi:** Pastikan Anda sudah menjalankan `npm link` atau copy folder SDK ke project.

### Error: "API key required"
**Solusi:** Pastikan `.env.local` sudah diisi dengan benar dan restart dev server.

### Socket tidak connect
**Solusi:** 
1. Pastikan print server sudah running
2. Check CORS settings di server
3. Pastikan `NEXT_PUBLIC_SOCKET_URL` benar

### Printer tidak muncul di list
**Solusi:**
1. Pastikan Print Client (Electron app) sudah running di laptop target
2. Check status di dashboard server (`http://localhost:3000/demo`)
3. Pastikan laptop tidak sleep/hibernate

---

## 🚀 Production Deployment

### 1. Update Environment Variables
```env
NEXT_PUBLIC_PRINT_SERVER_URL=https://print.yourdomain.com
NEXT_PUBLIC_PRINT_API_KEY=production-api-key-here
```

### 2. Build Next.js App
```bash
npm run build
npm start
```

### 3. Deploy ke Platform
- **Vercel:** Tambahkan env variables di dashboard
- **Netlify:** Set di Build & Deploy settings
- **Docker:** Include env file di container

---

## 📚 Resources

- [Print SDK README](../print-sdk/README.md)
- [Server API Documentation](../print-server/README.md)
- [Implementation Brief](../IMPLEMENTATION_BRIEF.md)

---

## 💡 Tips & Best Practices

1. **Selalu handle errors** dengan try-catch
2. **Gunakan loading states** untuk UX yang lebih baik
3. **Cache daftar printers** untuk mengurangi API calls
4. **Implement retry logic** untuk network failures
5. **Test dengan berbagai format data** sebelum production
6. **Monitor job status** untuk debugging
7. **Gunakan TypeScript** untuk type safety (SDK sudah include `.d.ts`)

---

**Happy Printing! 🖨️**
