const axios = require('axios');

// Configuration
const SERVER_URL = process.argv[2] || 'http://localhost:3000';
const PRINTER_ID = process.argv[3] || 'test-printer-001';

console.log('='.repeat(60));
console.log('Print System Test Script');
console.log('='.repeat(60));
console.log(`Server URL: ${SERVER_URL}`);
console.log(`Printer ID: ${PRINTER_ID}`);
console.log('='.repeat(60));

async function runTests() {
  try {
    // Test 1: Health Check
    console.log('\n[Test 1] Health Check...');
    const health = await axios.get(`${SERVER_URL}/health`);
    console.log('✓ Server is healthy');
    console.log(`  Active printers: ${health.data.printers}`);

    // Test 2: Get All Printers
    console.log('\n[Test 2] Get All Printers...');
    const printers = await axios.get(`${SERVER_URL}/api/printers`);
    console.log(`✓ Found ${printers.data.length} printer(s)`);
    printers.data.forEach(p => {
      console.log(`  - ${p.id}: ${p.name} (${p.location}) - ${p.online ? 'ONLINE' : 'OFFLINE'}`);
    });

    // Test 3: Get Specific Printer
    console.log(`\n[Test 3] Get Printer ${PRINTER_ID}...`);
    try {
      const printer = await axios.get(`${SERVER_URL}/api/printers/${PRINTER_ID}`);
      console.log('✓ Printer found');
      console.log(`  Name: ${printer.data.name}`);
      console.log(`  Location: ${printer.data.location}`);
      console.log(`  Status: ${printer.data.online ? 'ONLINE' : 'OFFLINE'}`);
      
      // Test 4: Send Print Job (only if printer is online)
      if (printer.data.online) {
        console.log('\n[Test 4] Send Test Print Job...');
        const printJob = await axios.post(`${SERVER_URL}/api/print`, {
          printerId: PRINTER_ID,
          printer: 'default',
          data: 'Test print from test script\n' +
                'Date: ' + new Date().toLocaleString() + '\n' +
                'Server: ' + SERVER_URL + '\n' +
                '\n\n\n'
        });
        console.log('✓ Print job sent');
        console.log(`  Job ID: ${printJob.data.jobId}`);
        
        // Wait a bit for job to complete
        console.log('  Waiting 2 seconds for job to complete...');
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Test 5: Check Job Status
        console.log('\n[Test 5] Check Job Status...');
        const job = await axios.get(`${SERVER_URL}/api/jobs/${printJob.data.jobId}`);
        console.log('✓ Job status retrieved');
        console.log(`  Status: ${job.data.status}`);
        console.log(`  Created: ${job.data.created_at}`);
        if (job.data.completed_at) {
          console.log(`  Completed: ${job.data.completed_at}`);
        }
        if (job.data.error_message) {
          console.log(`  Error: ${job.data.error_message}`);
        }
      } else {
        console.log('\n[Test 4] SKIPPED - Printer is offline');
        console.log('[Test 5] SKIPPED - Printer is offline');
      }
    } catch (error) {
      if (error.response && error.response.status === 404) {
        console.log('✗ Printer not found');
        console.log('  Make sure the client is running and registered');
        console.log('\n[Test 4] SKIPPED - Printer not found');
        console.log('[Test 5] SKIPPED - Printer not found');
      } else {
        throw error;
      }
    }

    // Test 6: Get All Jobs
    console.log('\n[Test 6] Get All Jobs...');
    const jobs = await axios.get(`${SERVER_URL}/api/jobs?limit=10`);
    console.log(`✓ Found ${jobs.data.length} job(s)`);
    jobs.data.slice(0, 5).forEach(j => {
      console.log(`  - Job #${j.id}: ${j.status} (${j.created_at})`);
    });

    console.log('\n' + '='.repeat(60));
    console.log('All tests completed successfully! ✓');
    console.log('='.repeat(60));

  } catch (error) {
    console.error('\n✗ Test failed:', error.message);
    if (error.response) {
      console.error('  Status:', error.response.status);
      console.error('  Data:', error.response.data);
    }
    process.exit(1);
  }
}

// Run tests
runTests();
