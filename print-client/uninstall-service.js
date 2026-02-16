const Service = require('node-windows').Service;
const path = require('path');

const svc = new Service({
  name: 'Remote Print Client',
  script: path.join(__dirname, 'client.js')
});

svc.on('uninstall', () => {
  console.log('✓ Service uninstalled successfully');
  console.log('\nYou can now delete the print-client folder if desired');
});

svc.on('alreadyuninstalled', () => {
  console.log('Service is not installed');
});

svc.on('error', (err) => {
  console.error('✗ Error:', err);
});

console.log('Uninstalling Remote Print Client service...');
svc.uninstall();
