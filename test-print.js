const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const os = require('os');

const PRINTER_NAME = "Gprinter S-4221";

// TSPL Command with explicit CRLF and standard setup
// Using a generic 40mm x 30mm label size setup
const tsplData = [
    'SIZE 40 mm, 30 mm',
    'GAP 3 mm, 0 mm',
    'DIRECTION 1',
    'CLS',
    'TEXT 20,20,"3",0,1,1,"TSPL TEST OK"',
    'BARCODE 20,60,"128",50,1,0,2,2,"123456"',
    'PRINT 1,1',
    '' // Empty line at end
].join('\r\n'); // Force Windows standard newlines

const tempFilePath = path.join(os.tmpdir(), 'test_print_tspl_v2.txt');

try {
    fs.writeFileSync(tempFilePath, tsplData);
    console.log(`Created TSPL test file: ${tempFilePath}`);
    console.log('--- CONTENT START ---');
    console.log(tsplData);
    console.log('--- CONTENT END ---');
    
    const cliPath = path.join(__dirname, 'print-client', 'src', 'RawPrinterCLI.exe');
    
    console.log(`Executing: "${cliPath}" "${PRINTER_NAME}" "${tempFilePath}"`);
    console.log('Sending job to spooler...');
    
    execFile(cliPath, [PRINTER_NAME, tempFilePath], (error, stdout, stderr) => {
        if (error) {
            console.error('Execution Error:', error);
            console.error('Stderr:', stderr);
        } else {
            console.log('Stdout:', stdout.trim());
            console.log('\nStatus: Data sent to Windows Spooler.');
            console.log('IF PRINTER DOES NOT PRINT:');
            console.log('1. The Label Size in script (40mm x 30mm) might be wrong.');
            console.log('2. The printer might be in "PAUSE" or Error state (check red light).');
            console.log('3. You might need to calibrate the printer (Hold FEED button 3 sec).');
        }
    });
    
} catch (err) {
    console.error('File write error:', err);
}
