export = PrintClient;

declare class PrintClient {
  constructor(config: PrintClient.Config);
  
  health(): Promise<PrintClient.HealthResponse>;
  getPrinters(): Promise<PrintClient.Printer[]>;
  getPrinter(printerId: string): Promise<PrintClient.Printer>;
  isPrinterOnline(printerId: string): Promise<boolean>;
  print(job: PrintClient.PrintJob): Promise<PrintClient.PrintResponse>;
  getJobs(filters?: PrintClient.JobFilters): Promise<PrintClient.Job[]>;
  getJob(jobId: number): Promise<PrintClient.Job>;
  waitForJob(jobId: number, timeout?: number, pollInterval?: number): Promise<PrintClient.Job>;
  printAndWait(job: PrintClient.PrintJob, timeout?: number): Promise<PrintClient.Job>;
  cleanupJobs(days?: number): Promise<PrintClient.CleanupResponse>;
}

declare namespace PrintClient {
  export interface Config {
    serverUrl: string;
    apiKey?: string;
    timeout?: number;
  }

  export interface HealthResponse {
    status: string;
    printers: number;
    timestamp: string;
    version: string;
    auth: string;
  }

  export interface Printer {
    id: string;
    name: string;
    location: string;
    status: string;
    last_seen: string;
    online: boolean;
  }

  export interface PrintJob {
    printerId: string;
    printer?: string;
    data: string;
  }

  export interface PrintResponse {
    success: boolean;
    jobId: number;
    message: string;
  }

  export interface Job {
    id: number;
    printer_id: string;
    printer_name: string;
    status: 'pending' | 'completed' | 'failed';
    created_at: string;
    completed_at?: string;
    error_message?: string;
  }

  export interface JobFilters {
    status?: 'pending' | 'completed' | 'failed';
    printerId?: string;
    limit?: number;
  }

  export interface CleanupResponse {
    success: boolean;
    deleted: number;
    message: string;
  }
}
