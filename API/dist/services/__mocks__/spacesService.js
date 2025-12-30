"use strict";
// src/services/__mocks__/spacesService.ts
// Manual mock for SpacesService - Jest will automatically use this when jest.mock() is called
Object.defineProperty(exports, "__esModule", { value: true });
exports.SpacesService = void 0;
// Mock storage for tracking uploads/deletes
const mockStorage = new Map();
exports.SpacesService = {
    isConfigured: jest.fn(() => true),
    uploadFile: jest.fn(async (options) => {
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
    }),
    deleteFile: jest.fn(async (key) => {
        mockStorage.delete(key);
        return true;
    }),
    fileExists: jest.fn(async (key) => {
        return mockStorage.has(key);
    }),
    extractKeyFromUrl: jest.fn((url) => {
        // Extract key from Spaces URL
        const match = url.match(/digitaloceanspaces\.com\/(.+)$/);
        return match ? match[1] : null;
    }),
    getPublicUrl: jest.fn((key) => {
        return `https://test-bucket.nyc3.cdn.digitaloceanspaces.com/${key}`;
    }),
    getConfig: jest.fn(() => ({
        configured: true,
        endpoint: 'nyc3.digitaloceanspaces.com',
        region: 'nyc3',
        bucket: 'test-bucket',
        cdnEnabled: true,
        cdnUrl: 'https://test-bucket.nyc3.cdn.digitaloceanspaces.com',
    })),
    // Test helpers
    __clearMockStorage: () => {
        mockStorage.clear();
        // Reset all mock functions
        Object.values(exports.SpacesService).forEach(fn => {
            if (typeof fn === 'function' && fn.mockClear) {
                fn.mockClear();
            }
        });
    },
    __getMockStorage: () => mockStorage,
};
// Default export for compatibility
exports.default = exports.SpacesService;
//# sourceMappingURL=spacesService.js.map