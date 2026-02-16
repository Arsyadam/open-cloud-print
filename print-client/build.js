const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const archiver = require('archiver');

console.log('='.repeat(60));
console.log('Building Windows Client Installer');
console.log('='.repeat(60));

const clientDir = __dirname;
const outputDir = path.join(__dirname, 'dist', 'windows');

// Create output directory
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

console.log('\nStep 1: Packaging client with pkg...');

// Package client.js into executable
exec(`npx pkg ${path.join(clientDir, 'client.js')} --targets node18-win-x64 --output ${path.join(outputDir, 'print-client.exe')}`, 
  (error, stdout, stderr) => {
    if (error) {
      console.error('Error packaging client:', error);
      console.error(stderr);
      return;
    }
    
    console.log(stdout);
    console.log('✓ Client packaged successfully');
    
    console.log('\nStep 2: Copying additional files...');
    
    // Copy necessary files
    const filesToCopy = [
      'config.json',
      'install-service.js',
      'uninstall-service.js',
      'package.json', // Needed for npm install dependencies
      'README.md'
    ];
    
    filesToCopy.forEach(file => {
      if (fs.existsSync(path.join(clientDir, file))) {
        fs.copyFileSync(
            path.join(clientDir, file),
            path.join(outputDir, file)
        );
      }
    });
    
    // Create install.bat
    const installBat = `@echo off
echo ============================================================
echo Remote Print Client - Windows Installer
echo ============================================================
echo.
echo This will install the Print Client as a Windows Service.
echo.
pause

echo.
echo Installing dependencies...
call npm install --production

echo.
echo Installing service...
call npm run install-service

echo.
echo ============================================================
echo Installation Complete!
echo ============================================================
echo.
echo The Print Client service has been installed and started.
echo You can manage it via:
echo   - Services (services.msc)
echo   - Task Manager ^> Services tab
echo.
echo Before starting, please edit config.json with your settings.
echo.
pause
`;
    
    fs.writeFileSync(path.join(outputDir, 'install.bat'), installBat);
    
    // Create uninstall.bat
    const uninstallBat = `@echo off
echo ============================================================
echo Remote Print Client - Uninstaller
echo ============================================================
echo.
echo This will uninstall the Print Client service.
echo.
pause

echo.
echo Uninstalling service...
call npm run uninstall-service

echo.
echo ============================================================
echo Uninstallation Complete!
echo ============================================================
echo.
pause
`;
    
    fs.writeFileSync(path.join(outputDir, 'uninstall.bat'), uninstallBat);
    
    console.log('✓ Additional files copied');
    
    console.log('\nStep 3: Creating ZIP archive...');
    
    // Create ZIP archive
    const zipPath = path.join(__dirname, 'dist', 'print-client-windows.zip');
    const output = fs.createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });
    
    output.on('close', () => {
      console.log('✓ ZIP archive created');
      console.log(`  Size: ${(archive.pointer() / 1024 / 1024).toFixed(2)} MB`);
      console.log(`  Location: ${zipPath}`);
      console.log('\n' + '='.repeat(60));
      console.log('Build Complete!');
      console.log('='.repeat(60));
      console.log('To create an MSI, you would normally need WiX Toolset.');
      console.log('This script generates a text-based installer (install.bat) and the executable.');
      console.log('You can distribute the ZIP file.');
      console.log('='.repeat(60));
    });
    
    archive.on('error', (err) => {
      throw err;
    });
    
    archive.pipe(output);
    archive.directory(outputDir, 'print-client');
    archive.finalize();
  }
);
