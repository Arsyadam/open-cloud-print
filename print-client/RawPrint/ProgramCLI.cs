using System;
using System.IO;
using RawPrint;

class Program
{
    static void Main(string[] args)
    {
        if (args.Length < 2)
        {
            Console.WriteLine("Usage: RawPrinterCLI.exe <PrinterName> <FilePath>");
            return;
        }

        string printerName = args[0];
        string filePath = args[1];

        if (!File.Exists(filePath))
        {
            Console.Error.WriteLine("Error: File not found: " + filePath);
            Environment.Exit(1);
        }

        try
        {
            bool success = RawPrinterHelper.SendFileToPrinter(printerName, filePath);
            if (success)
            {
                Console.WriteLine("Success");
            }
            else
            {
                Console.Error.WriteLine("Error sending data to printer (Win32 API returned false)");
                Environment.Exit(2);
            }
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine("Exception: " + ex.Message);
            Environment.Exit(3);
        }
    }
}
