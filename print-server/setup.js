#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log('='.repeat(60));
console.log('Remote Print Server - Setup Wizard');
console.log('='.repeat(60));
console.log('');

const questions = [
  {
    key: 'PORT',
    question: 'Server port (default: 3000): ',
    default: '3000'
  },
  {
    key: 'REQUIRE_API_KEY',
    question: 'Require API key for print requests? (yes/no, default: yes): ',
    default: 'yes',
    transform: (val) => val.toLowerCase() === 'yes' ? 'true' : 'false'
  }
];

const config = {
  NODE_ENV: 'production'
};

let currentQuestion = 0;

function askQuestion() {
  if (currentQuestion >= questions.length) {
    finishSetup();
    return;
  }

  const q = questions[currentQuestion];
  rl.question(q.question, (answer) => {
    const value = answer.trim() || q.default;
    config[q.key] = q.transform ? q.transform(value) : value;
    currentQuestion++;
    askQuestion();
  });
}

function finishSetup() {
  console.log('\n' + '='.repeat(60));
  console.log('Generating secure API secret...');
  
  // Generate secure random secret
  config.API_SECRET = crypto.randomBytes(32).toString('hex');
  
  // Generate 3 API keys
  const apiKeys = [
    crypto.randomBytes(16).toString('hex'),
    crypto.randomBytes(16).toString('hex'),
    crypto.randomBytes(16).toString('hex')
  ];
  config.API_KEYS = apiKeys.join(',');
  
  // Create .env file
  const envContent = Object.entries(config)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  
  fs.writeFileSync('.env', envContent);
  
  console.log('✓ Configuration saved to .env');
  console.log('');
  console.log('='.repeat(60));
  console.log('Setup Complete!');
  console.log('='.repeat(60));
  console.log('');
  console.log('Your API Keys (save these securely):');
  console.log('');
  apiKeys.forEach((key, index) => {
    console.log(`  API Key ${index + 1}: ${key}`);
  });
  console.log('');
  console.log('Configuration:');
  console.log(`  Port: ${config.PORT}`);
  console.log(`  API Authentication: ${config.REQUIRE_API_KEY === 'true' ? 'Enabled' : 'Disabled'}`);
  console.log('');
  console.log('Next steps:');
  console.log('  1. npm install');
  console.log('  2. npm start');
  console.log('');
  console.log('For production deployment:');
  console.log('  - Keep your .env file secure (never commit to git)');
  console.log('  - Share API keys securely with your team');
  console.log('  - Setup SSL/HTTPS with nginx or cloudflare');
  console.log('');
  console.log('='.repeat(60));
  
  rl.close();
}

// Check if .env already exists
if (fs.existsSync('.env')) {
  rl.question('.env file already exists. Overwrite? (yes/no): ', (answer) => {
    if (answer.toLowerCase() === 'yes') {
      askQuestion();
    } else {
      console.log('Setup cancelled.');
      rl.close();
    }
  });
} else {
  askQuestion();
}
