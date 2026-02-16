const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const os = require('os');
const PRINTER_NAME = "Gprinter S-4221";

// Plain Text / ESC/POS approach
const escData = "Hello World\nTesting Plain Text\n\n\n\n\n";

const tempFilePath = path.join(os.tmpdir(), 'test_print_escp.txt');

try {
    fs.writeFileSync(tempFilePath, escData);
    console.log(`Created ESC/POS test file: ${tempFilePath}`);
    
    const cliPath = path.join(__dirname, 'print-client', 'src', 'RawPrinterCLI.exe');
    
    console.log(`Executing: "${cliPath}" "${PRINTER_NAME}" "${tempFilePath}"`);
    
    execFile(cliPath, [PRINTER_NAME, tempFilePath], (error, stdout, stderr) => {
        if (error) {
            console.error('Execution Error:', error);
        } else {
            console.log('Stdout:', stdout);
            console.log('Done.');
        }
    });

} catch (err) {
    console.error('Error:', err);
}
