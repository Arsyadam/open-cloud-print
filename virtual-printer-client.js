const io = require('./print-client/node_modules/socket.io-client');

const SERVER_URL = 'https://print-hub.yumindo.net';
const PRINTER_ID = 'virtual-printer-001';
const PRINTER_NAME = 'Virtual Test Printer';
const LOCATION = 'Development Environment';

console.log('='.repeat(50));
console.log('Virtual Print Client Simulation');
console.log('='.repeat(50));

const socket = io(SERVER_URL, {
    reconnection: true,
    query: {
       clientType: 'desktop'
    }
});

socket.on('connect', () => {
    console.log('✓ Connected to Print Server');
    
    console.log(`\nRegistering printer: ${PRINTER_NAME} (${PRINTER_ID})...`);
    socket.emit('register', {
        printerId: PRINTER_ID,
        name: PRINTER_NAME,
        location: LOCATION
    });
});

socket.on('register-success', () => {
    console.log('✓ Printer registered successfully!');
    console.log('\nReady to receive print jobs...');
});

socket.on('disconnect', () => {
    console.log('! Disconnected from Print Server');
});

socket.on('print-job', (job) => {
    console.log(`\n[INCOMING JOB] Job #${job.jobId} received`);
    console.log('----------------------------------------');
    console.log('Processing print data...');
    
    // Simulate printing delay
    setTimeout(() => {
        console.log('✓ Print job processed successfully');
        socket.emit('job-complete', { 
            jobId: job.jobId, 
            status: 'completed' 
        });
        console.log('✓ Completion status sent to server');
    }, 2000);
});

// Handle errors
socket.on('connect_error', (err) => {
    console.error('Connection error:', err.message);
});
