const PrintClient = require('./print-sdk/index.js');
const readline = require('readline');

// Create readline interface for user input
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const client = new PrintClient({ 
  serverUrl: 'https://print-hub.yumindo.net',
  apiKey: 'key1' // Change this to your production API key if required
});

async function main() {
  console.log('='.repeat(50));
  console.log('Remote Print SDK Test Utility');
  console.log('='.repeat(50));

  try {
    // 1. Check Server Health
    console.log('\nChecking server health...');
    try {
      const health = await client.health();
      console.log('✓ Server is reachable');
      console.log(`  Up since: ${new Date(Date.now() - health.uptime * 1000).toLocaleString()}`);
    } catch (e) {
      console.error('✗ Server is unreachable. Please start the Print Server first.');
      process.exit(1);
    }

    // 2. List Printers
    console.log('\nFetching available printers...');
    const printers = await client.getPrinters();

    if (printers.length === 0) {
      console.log('There are no printers connected.');
      console.log('Please start the Print Client and register a printer.');
      process.exit(0);
    }

    console.log(`Found ${printers.length} printer(s):\n`);
    printers.forEach((p, index) => {
        const status = p.online ? 'ONLINE' : 'OFFLINE';
        console.log(`[${index + 1}] ${p.name} (ID: ${p.id}) - ${status} - Location: ${p.location}`);
    });

    // 3. Select Printer
    rl.question('\nEnter the number of the printer to test (or 0 to exit): ', async (answer) => {
      const selection = parseInt(answer);
      if (isNaN(selection) || selection <= 0 || selection > printers.length) {
        console.log('Exiting...');
        rl.close();
        return;
      }

      const selectedPrinter = printers[selection - 1];
      
      if (!selectedPrinter.online) {
        console.log('Warning: This printer is currently OFFLINE. The job may fail or queue.');
      }

      // 4. Send Test Job
      console.log(`\nSending test print job to "${selectedPrinter.name}"...`);
      
      const testData = `
--------------------------------
      TEST PRINT COMPLETE
--------------------------------
Printer: ${selectedPrinter.name}
Time: ${new Date().toLocaleString()}
SDK Test: Passed
--------------------------------
\n\n\n`;

      try {
        const result = await client.printAndWait({
          printerId: selectedPrinter.id,
          data: testData
        });

        console.log('✓ Print Job Completed Successfully!');
        console.log(`  Job ID: ${result.id}`);
        console.log(`  Status: ${result.status}`);
        
      } catch (err) {
        console.error('✗ Print Job Failed:', err.message);
      }
      
      rl.close();
    });

  } catch (err) {
    console.error('Error:', err.message);
    rl.close();
  }
}

main();
