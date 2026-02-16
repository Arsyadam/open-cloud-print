const fs = require('fs');
const path = require('path');
const archiver = require('archiver');

console.log('='.repeat(60));
console.log('Packaging Electron Build');
console.log('='.repeat(60));

const sourceDir = path.join(__dirname, 'dist-electron', 'win-unpacked');
const outputDir = path.join(__dirname, 'dist');
const zipPath = path.join(outputDir, 'PrintClient-Setup.zip');

if (!fs.existsSync(sourceDir)) {
  console.error('Error: Electron build not found. Run "npm run pack" first.');
  process.exit(1);
}

// Create output directory
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

console.log('Creating ZIP archive from Electron build...');

const output = fs.createWriteStream(zipPath);
const archive = archiver('zip', { zlib: { level: 9 } });

output.on('close', () => {
  console.log('✓ ZIP archive created');
  console.log(`  Size: ${(archive.pointer() / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  Location: ${zipPath}`);
  console.log('\n' + '='.repeat(60));
  console.log('Build Complete!');
  console.log('1. Extract the ZIP file.');
  console.log('2. Run "Print Client.exe".');
  console.log('3. The app will add itself to startup automatically.');
  console.log('='.repeat(60));
});

archive.on('error', (err) => {
  throw err;
});

archive.pipe(output);
archive.directory(sourceDir, 'PrintClient');
archive.finalize();
