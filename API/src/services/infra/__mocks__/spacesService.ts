// src/services/__mocks__/spacesService.ts
// Manual mock for SpacesService - Jest will automatically use this when jest.mock() is called

// Mock storage for tracking uploads/deletes
const mockStorage = new Map<string, { buffer: Buffer; filename: string; mimetype: string }>();

// Create mock functions
const isConfigured = jest.fn(() => true);

const uploadFile = jest.fn(async (options: any) => {
  const { buffer, filename, mimetype, folder = 'imagens' } = options;
  const key = `${folder}/${filename}`;
  
  // Store in mock storage
  mockStorage.set(key, { buffer, filename, mimetype });
  
  // Return mock Spaces response
  return {
    url: `https://test-bucket.nyc3.digitaloceanspaces.com/${key}`,
    cdnUrl: `https://test-bucket.nyc3.cdn.digitaloceanspaces.com/${key}`,
    key,
    bucket: 'test-bucket',
    size: buffer.length,
  };
});

const deleteFile = jest.fn(async (key: string) => {
  mockStorage.delete(key);
  return true;
});

const fileExists = jest.fn(async (key: string) => {
  return mockStorage.has(key);
});

const extractKeyFromUrl = jest.fn((url: string) => {
  // Extract key from Spaces URL - match both direct and CDN URLs
  const match = url.match(/digitaloceanspaces\.com\/(.+)$/);
  return match ? match[1] : null;
});

const getPublicUrl = jest.fn((key: string) => {
  return `https://test-bucket.nyc3.cdn.digitaloceanspaces.com/${key}`;
});

const getConfig = jest.fn(() => ({
  configured: true,
  endpoint: 'nyc3.digitaloceanspaces.com',
  region: 'nyc3',
  bucket: 'test-bucket',
  cdnEnabled: true,
  cdnUrl: 'https://test-bucket.nyc3.cdn.digitaloceanspaces.com',
}));

const __clearMockStorage = () => {
  mockStorage.clear();
  // Clear all mock call history
  isConfigured.mockClear();
  uploadFile.mockClear();
  deleteFile.mockClear();
  fileExists.mockClear();
  extractKeyFromUrl.mockClear();
  getPublicUrl.mockClear();
  getConfig.mockClear();
};

const __getMockStorage = () => mockStorage;

// Export the mock service
export const SpacesService = {
  isConfigured,
  uploadFile,
  deleteFile,
  fileExists,
  extractKeyFromUrl,
  getPublicUrl,
  getConfig,
  __clearMockStorage,
  __getMockStorage,
};

// Default export
export default SpacesService;
