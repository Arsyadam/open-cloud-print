const Service = require('node-windows').Service;
const path = require('path');

// Validate config exists
const configPath = path.join(__dirname, 'config.json');
const fs = require('fs');

if (!fs.existsSync(configPath)) {
  console.error('✗ config.json not found!');
  console.log('Please create config.json before installing service');
  process.exit(1);
}

const svc = new Service({
  name: 'Remote Print Client',
  description: 'WebSocket client untuk remote printing system',
  script: path.join(__dirname, 'client.js'),
  nodeOptions: [
    '--max_old_space_size=512'
  ],
  env: [
    {
      name: 'NODE_ENV',
      value: 'production'
    }
  ],
  workingDirectory: __dirname,
  allowServiceLogon: true
});

svc.on('install', () => {
  console.log('✓ Service installed successfully');
  console.log('\nStarting service...');
  svc.start();
});

svc.on('alreadyinstalled', () => {
  console.log('✗ Service already installed');
  console.log('\nTo reinstall:');
  console.log('1. Run: node uninstall-service.js');
  console.log('2. Run: node install-service.js');
});

svc.on('start', () => {
  console.log('✓ Service started successfully');
  console.log('\nService details:');
  console.log('  Name: ' + svc.name);
  console.log('  Script: ' + svc.script);
  console.log('\nYou can manage the service via:');
  console.log('  - Windows Services (services.msc)');
  console.log('  - Task Manager > Services tab');
  console.log('\nService logs location:');
  console.log('  ' + path.join(__dirname, 'daemon'));
});

svc.on('error', (err) => {
  console.error('✗ Service error:', err);
});

console.log('Installing Remote Print Client service...');
console.log('This may take a few moments...\n');
svc.install();
