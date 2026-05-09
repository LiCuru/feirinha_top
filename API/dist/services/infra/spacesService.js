"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SpacesService = void 0;
// src/services/infra/spacesService.ts
const client_s3_1 = require("@aws-sdk/client-s3");
const s3_request_presigner_1 = require("@aws-sdk/s3-request-presigner");
const errorHandler_1 = require("../../middleware/errorHandler");
// DigitalOcean Spaces configuration
const spacesEndpoint = (process.env.SPACES_ENDPOINT || 'nyc3.digitaloceanspaces.com').replace(/^https?:\/\//, '');
const spacesRegion = process.env.SPACES_REGION || 'nyc3';
const spacesBucket = process.env.SPACES_BUCKET || 'ecde-images';
const spacesAccessKey = process.env.SPACES_ACCESS_KEY;
const spacesSecretKey = process.env.SPACES_SECRET_KEY;
const spacesCdnUrl = process.env.SPACES_CDN_URL; // Optional CDN URL
// Validate required environment variables
if (!spacesAccessKey || !spacesSecretKey) {
    console.warn('[SpacesService] WARNING: SPACES_ACCESS_KEY or SPACES_SECRET_KEY not configured. Spaces storage will not work.');
}
// Initialize S3 client for DigitalOcean Spaces
const s3Client = new client_s3_1.S3Client({
    endpoint: `https://${spacesEndpoint}`,
    region: spacesRegion,
    credentials: spacesAccessKey && spacesSecretKey ? {
        accessKeyId: spacesAccessKey,
        secretAccessKey: spacesSecretKey,
    } : undefined,
    forcePathStyle: false, // DigitalOcean Spaces uses virtual-hosted-style
});
class SpacesService {
    /**
     * Check if Spaces is properly configured
     */
    static isConfigured() {
        return !!(spacesAccessKey && spacesSecretKey && spacesBucket);
    }
    /**
     * Upload a file to DigitalOcean Spaces
     */
    static async uploadFile(options) {
        if (!this.isConfigured()) {
            throw new errorHandler_1.ValidationError('DigitalOcean Spaces is not configured. Please set SPACES_ACCESS_KEY, SPACES_SECRET_KEY, and SPACES_BUCKET.');
        }
        const { buffer, filename, mimetype, isPublic = true, folder = 'imagens' } = options;
        // Generate S3 key (path in bucket)
        const key = folder ? `${folder}/${filename}` : filename;
        try {
            // Upload to Spaces
            const command = new client_s3_1.PutObjectCommand({
                Bucket: spacesBucket,
                Key: key,
                Body: buffer,
                ContentType: mimetype,
                ACL: isPublic ? 'public-read' : 'private',
                Metadata: {
                    'uploaded-at': new Date().toISOString(),
                },
            });
            await s3Client.send(command);
            // Generate URLs
            const baseUrl = `https://${spacesBucket}.${spacesEndpoint}`;
            const url = `${baseUrl}/${key}`;
            const cdnUrl = spacesCdnUrl ? `${spacesCdnUrl}/${key}` : undefined;
            return {
                url,
                cdnUrl,
                key,
                bucket: spacesBucket,
                size: buffer.length,
            };
        }
        catch (error) {
            console.error('[SpacesService] Upload error:', JSON.stringify({
                message: error?.message,
                code: error?.Code || error?.code,
                statusCode: error?.$metadata?.httpStatusCode,
                name: error?.name,
                endpoint: `https://${spacesBucket}.${spacesEndpoint}`,
                key,
            }, null, 2));
            throw new errorHandler_1.ValidationError(`Falha ao fazer upload da imagem para o Spaces: ${error?.message ?? 'unknown'}`);
        }
    }
    /**
     * Delete a file from DigitalOcean Spaces
     */
    static async deleteFile(key) {
        if (!this.isConfigured()) {
            throw new errorHandler_1.ValidationError('DigitalOcean Spaces is not configured.');
        }
        try {
            const command = new client_s3_1.DeleteObjectCommand({
                Bucket: spacesBucket,
                Key: key,
            });
            await s3Client.send(command);
        }
        catch (error) {
            console.error('[SpacesService] Delete error:', error);
            throw new errorHandler_1.ValidationError('Falha ao deletar a imagem do Spaces');
        }
    }
    /**
     * Check if a file exists in Spaces
     */
    static async fileExists(key) {
        if (!this.isConfigured()) {
            return false;
        }
        try {
            const command = new client_s3_1.HeadObjectCommand({
                Bucket: spacesBucket,
                Key: key,
            });
            await s3Client.send(command);
            return true;
        }
        catch (error) {
            if (error.name === 'NotFound' || error.$metadata?.httpStatusCode === 404) {
                return false;
            }
            console.error('[SpacesService] File exists check error:', error);
            return false;
        }
    }
    /**
     * Generate a signed URL for temporary access to a private file
     */
    static async generateSignedUrl(key, expiresIn = 3600) {
        if (!this.isConfigured()) {
            throw new errorHandler_1.ValidationError('DigitalOcean Spaces is not configured.');
        }
        try {
            const command = new client_s3_1.PutObjectCommand({
                Bucket: spacesBucket,
                Key: key,
            });
            const signedUrl = await (0, s3_request_presigner_1.getSignedUrl)(s3Client, command, { expiresIn });
            return signedUrl;
        }
        catch (error) {
            console.error('[SpacesService] Signed URL generation error:', error);
            throw new errorHandler_1.ValidationError('Falha ao gerar URL assinada');
        }
    }
    /**
     * Extract the S3 key from a Spaces URL
     */
    static extractKeyFromUrl(url) {
        try {
            // Handle CDN URL
            if (spacesCdnUrl && url.startsWith(spacesCdnUrl)) {
                return url.replace(`${spacesCdnUrl}/`, '');
            }
            // Handle direct Spaces URL
            const baseUrl = `https://${spacesBucket}.${spacesEndpoint}`;
            if (url.startsWith(baseUrl)) {
                return url.replace(`${baseUrl}/`, '');
            }
            // URL doesn't match expected format
            return null;
        }
        catch (error) {
            console.error('[SpacesService] Extract key error:', error);
            return null;
        }
    }
    /**
     * Get the public URL for a file (CDN if available, otherwise direct Spaces URL)
     */
    static getPublicUrl(key) {
        if (spacesCdnUrl) {
            return `${spacesCdnUrl}/${key}`;
        }
        return `https://${spacesBucket}.${spacesEndpoint}/${key}`;
    }
    /**
     * Get Spaces configuration info (for debugging)
     */
    static getConfig() {
        return {
            configured: this.isConfigured(),
            endpoint: spacesEndpoint,
            region: spacesRegion,
            bucket: spacesBucket,
            cdnEnabled: !!spacesCdnUrl,
            cdnUrl: spacesCdnUrl,
        };
    }
}
exports.SpacesService = SpacesService;
//# sourceMappingURL=spacesService.js.map