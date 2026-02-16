# Print Client SDK

JavaScript/TypeScript SDK untuk integrasi dengan Remote Print System.

## Installation

```bash
npm install @arsyadam/print-client-sdk
```

## Quick Start

```javascript
const PrintClient = require('@arsyadam/print-client-sdk');

// Initialize client
const client = new PrintClient({
  serverUrl: 'https://print-hub.yumindo.net',
  apiKey: 'your-api-key-here'
});

// Send print job
async function printReceipt() {
  try {
    const result = await client.print({
      printerId: 'printer-001',
      printer: 'ThermalPrinter',
      data: 'Hello World!\n\n\n'
    });
    
    console.log('Print job sent:', result.jobId);
  } catch (error) {
    console.error('Print failed:', error.message);
  }
}

printReceipt();
```

## TypeScript Support

```typescript
import PrintClient from '@arsyadam/print-client-sdk';

const client = new PrintClient({
  serverUrl: 'https://print-hub.yumindo.net',
  apiKey: 'your-api-key-here'
});

// Full type safety
const printers = await client.getPrinters();
```

## API Reference

### Constructor

```javascript
new PrintClient(config)
```

**Parameters:**
- `config.serverUrl` (string, required) - Print server URL
- `config.apiKey` (string, optional) - API key for authentication
- `config.timeout` (number, optional) - Request timeout in ms (default: 30000)

### Methods

#### `health()`

Check server health status.

```javascript
const health = await client.health();
// { status: 'ok', printers: 2, timestamp: '...', version: '1.0.0' }
```

#### `getPrinters()`

Get all registered printers.

```javascript
const printers = await client.getPrinters();
// [{ id: 'printer-001', name: '...', online: true, ... }]
```

#### `getPrinter(printerId)`

Get specific printer by ID.

```javascript
const printer = await client.getPrinter('printer-001');
// { id: 'printer-001', name: '...', online: true, ... }
```

#### `isPrinterOnline(printerId)`

Check if printer is online.

```javascript
const isOnline = await client.isPrinterOnline('printer-001');
// true or false
```

#### `print(job)`

Send print job to printer.

```javascript
const result = await client.print({
  printerId: 'printer-001',
  printer: 'ThermalPrinter',  // optional
  data: 'Print data here'
});
// { success: true, jobId: 123, message: '...' }
```

#### `getJobs(filters)`

Get print jobs with optional filters.

```javascript
const jobs = await client.getJobs({
  status: 'completed',  // optional: 'pending', 'completed', 'failed'
  printerId: 'printer-001',  // optional
  limit: 50  // optional, default: 100
});
```

#### `getJob(jobId)`

Get specific job by ID.

```javascript
const job = await client.getJob(123);
// { id: 123, status: 'completed', ... }
```

#### `waitForJob(jobId, timeout, pollInterval)`

Wait for job to complete.

```javascript
const job = await client.waitForJob(123, 30000, 1000);
// Returns when job is completed or throws on failure/timeout
```

#### `printAndWait(job, timeout)`

Print and wait for completion in one call.

```javascript
const job = await client.printAndWait({
  printerId: 'printer-001',
  data: 'Print data'
}, 30000);
// Returns completed job or throws on failure
```

#### `cleanupJobs(days)`

Delete old jobs.

```javascript
const result = await client.cleanupJobs(30);
// { success: true, deleted: 15, message: '...' }
```

## Usage Examples

### Express.js Integration

```javascript
const express = require('express');
const PrintClient = require('@arsyadam/print-client-sdk');

const app = express();
app.use(express.json());

const printClient = new PrintClient({
  serverUrl: process.env.PRINT_SERVER_URL,
  apiKey: process.env.PRINT_API_KEY
});

app.post('/print-receipt', async (req, res) => {
  try {
    const { printerId, receiptData } = req.body;
    
    // Check printer online
    const isOnline = await printClient.isPrinterOnline(printerId);
    if (!isOnline) {
      return res.status(503).json({ error: 'Printer offline' });
    }
    
    // Print and wait
    const job = await printClient.printAndWait({
      printerId,
      data: receiptData
    });
    
    res.json({ success: true, jobId: job.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(3000);
```

### Next.js API Route

```javascript
// pages/api/print.js
import PrintClient from '@arsyadam/print-client-sdk';

const client = new PrintClient({
  serverUrl: process.env.PRINT_SERVER_URL,
  apiKey: process.env.PRINT_API_KEY
});

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const result = await client.print(req.body);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
```

### React Hook

```javascript
import { useState } from 'react';
import PrintClient from '@arsyadam/print-client-sdk';

const client = new PrintClient({
  serverUrl: process.env.REACT_APP_PRINT_SERVER,
  apiKey: process.env.REACT_APP_PRINT_API_KEY
});

export function usePrint() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const print = async (printerId, data) => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await client.printAndWait({
        printerId,
        data
      });
      return result;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return { print, loading, error };
}
```

### ESC/POS Thermal Printer

```javascript
// Generate ESC/POS commands
function generateReceipt(order) {
  let receipt = '';
  
  // Initialize printer
  receipt += '\x1B\x40'; // ESC @
  
  // Center align
  receipt += '\x1B\x61\x01'; // ESC a 1
  
  // Bold text
  receipt += '\x1B\x45\x01'; // ESC E 1
  receipt += 'TOKO SAYA\n';
  receipt += '\x1B\x45\x00'; // ESC E 0
  
  // Normal text
  receipt += 'Jl. Example No. 123\n';
  receipt += 'Telp: 0812-3456-7890\n';
  receipt += '================================\n';
  
  // Left align
  receipt += '\x1B\x61\x00'; // ESC a 0
  
  // Order items
  order.items.forEach(item => {
    receipt += `${item.name.padEnd(20)} ${item.price.toString().padStart(10)}\n`;
  });
  
  receipt += '================================\n';
  receipt += `TOTAL${order.total.toString().padStart(27)}\n`;
  receipt += '\n\n\n';
  
  // Cut paper
  receipt += '\x1D\x56\x00'; // GS V 0
  
  return receipt;
}

// Print receipt
const order = {
  items: [
    { name: 'Nasi Goreng', price: 15000 },
    { name: 'Es Teh', price: 5000 }
  ],
  total: 20000
};

await client.print({
  printerId: 'printer-001',
  data: generateReceipt(order)
});
```

## Error Handling

```javascript
try {
  await client.print({ ... });
} catch (error) {
  if (error.response) {
    // Server responded with error
    console.error('Status:', error.response.status);
    console.error('Data:', error.response.data);
  } else if (error.request) {
    // No response received
    console.error('No response from server');
  } else {
    // Other errors
    console.error('Error:', error.message);
  }
}
```

## Environment Variables

```env
PRINT_SERVER_URL=https://print-hub.yumindo.net
PRINT_API_KEY=your-api-key-here
```

## License

MIT
