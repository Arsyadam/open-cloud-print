const axios = require('axios');

class PrintClient {
  /**
   * Initialize Print Client
   * @param {Object} config - Configuration object
   * @param {string} config.serverUrl - Print server URL
   * @param {string} config.apiKey - API key for authentication
   */
  constructor(config) {
    if (!config || !config.serverUrl) {
      throw new Error('serverUrl is required');
    }

    this.serverUrl = config.serverUrl.replace(/\/$/, ''); // Remove trailing slash
    this.apiKey = config.apiKey;
    this.timeout = config.timeout || 30000;

    this.client = axios.create({
      baseURL: this.serverUrl,
      timeout: this.timeout,
      headers: this.apiKey ? { 'X-API-Key': this.apiKey } : {}
    });
  }

  /**
   * Check server health
   * @returns {Promise<Object>} Health status
   */
  async health() {
    const response = await this.client.get('/health');
    return response.data;
  }

  /**
   * Get all printers
   * @returns {Promise<Array>} List of printers
   */
  async getPrinters() {
    const response = await this.client.get('/api/printers');
    return response.data;
  }

  /**
   * Get printer by ID
   * @param {string} printerId - Printer ID
   * @returns {Promise<Object>} Printer details
   */
  async getPrinter(printerId) {
    const response = await this.client.get(`/api/printers/${printerId}`);
    return response.data;
  }

  /**
   * Check if printer is online
   * @param {string} printerId - Printer ID
   * @returns {Promise<boolean>} True if online
   */
  async isPrinterOnline(printerId) {
    try {
      const printer = await this.getPrinter(printerId);
      return printer.online === true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Send print job
   * @param {Object} job - Print job
   * @param {string} job.printerId - Target printer ID
   * @param {string} job.printer - Printer name (optional)
   * @param {string} job.data - Print data (ESC/POS, text, etc)
   * @returns {Promise<Object>} Job result with jobId
   */
  async print(job) {
    if (!job || !job.printerId || !job.data) {
      throw new Error('printerId and data are required');
    }

    const response = await this.client.post('/api/print', {
      printerId: job.printerId,
      printer: job.printer || 'default',
      data: job.data
    });

    return response.data;
  }

  /**
   * Get all jobs
   * @param {Object} filters - Filter options
   * @param {string} filters.status - Filter by status (pending, completed, failed)
   * @param {string} filters.printerId - Filter by printer ID
   * @param {number} filters.limit - Limit results (default: 100)
   * @returns {Promise<Array>} List of jobs
   */
  async getJobs(filters = {}) {
    const params = {};
    if (filters.status) params.status = filters.status;
    if (filters.printerId) params.printerId = filters.printerId;
    if (filters.limit) params.limit = filters.limit;

    const response = await this.client.get('/api/jobs', { params });
    return response.data;
  }

  /**
   * Get job by ID
   * @param {number} jobId - Job ID
   * @returns {Promise<Object>} Job details
   */
  async getJob(jobId) {
    const response = await this.client.get(`/api/jobs/${jobId}`);
    return response.data;
  }

  /**
   * Wait for job completion
   * @param {number} jobId - Job ID
   * @param {number} timeout - Timeout in ms (default: 30000)
   * @param {number} pollInterval - Poll interval in ms (default: 1000)
   * @returns {Promise<Object>} Completed job
   */
  async waitForJob(jobId, timeout = 30000, pollInterval = 1000) {
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      const job = await this.getJob(jobId);
      
      if (job.status === 'completed') {
        return job;
      }
      
      if (job.status === 'failed') {
        throw new Error(`Print job failed: ${job.error_message || 'Unknown error'}`);
      }

      await new Promise(resolve => setTimeout(resolve, pollInterval));
    }

    throw new Error('Job timeout');
  }

  /**
   * Print and wait for completion
   * @param {Object} job - Print job
   * @param {number} timeout - Timeout in ms (default: 30000)
   * @returns {Promise<Object>} Completed job
   */
  async printAndWait(job, timeout = 30000) {
    const result = await this.print(job);
    return await this.waitForJob(result.jobId, timeout);
  }

  /**
   * Cleanup old jobs
   * @param {number} days - Delete jobs older than X days (default: 30)
   * @returns {Promise<Object>} Cleanup result
   */
  async cleanupJobs(days = 30) {
    const response = await this.client.delete('/api/jobs/cleanup', {
      params: { days }
    });
    return response.data;
  }
}

module.exports = PrintClient;
