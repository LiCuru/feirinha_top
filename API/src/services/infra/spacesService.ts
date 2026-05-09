// src/services/infra/spacesService.ts
import { S3Client, PutObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ValidationError } from '../../middleware/errorHandler';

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
const s3Client = new S3Client({
    endpoint: `https://${spacesEndpoint}`,
    region: spacesRegion,
    credentials: spacesAccessKey && spacesSecretKey ? {
        accessKeyId: spacesAccessKey,
        secretAccessKey: spacesSecretKey,
    } : undefined,
    forcePathStyle: false, // DigitalOcean Spaces uses virtual-hosted-style
});

export interface UploadToSpacesOptions {
    buffer: Buffer;
    filename: string;
    mimetype: string;
    isPublic?: boolean; // Whether the file should be publicly accessible
    folder?: string; // Subfolder in the bucket (e.g., 'imagens', 'avatars')
}

export interface SpacesFileInfo {
    url: string;
    cdnUrl?: string;
    key: string; // S3 object key
    bucket: string;
    size: number;
}

export class SpacesService {
    /**
     * Check if Spaces is properly configured
     */
    static isConfigured(): boolean {
        return !!(spacesAccessKey && spacesSecretKey && spacesBucket);
    }

    /**
     * Upload a file to DigitalOcean Spaces
     */
    static async uploadFile(options: UploadToSpacesOptions): Promise<SpacesFileInfo> {
        if (!this.isConfigured()) {
            throw new ValidationError('DigitalOcean Spaces is not configured. Please set SPACES_ACCESS_KEY, SPACES_SECRET_KEY, and SPACES_BUCKET.');
        }

        const { buffer, filename, mimetype, isPublic = true, folder = 'imagens' } = options;

        // Generate S3 key (path in bucket)
        const key = folder ? `${folder}/${filename}` : filename;

        try {
            // Upload to Spaces
            const command = new PutObjectCommand({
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
        } catch (error: any) {
            console.error('[SpacesService] Upload error:', JSON.stringify({
                message: error?.message,
                code: error?.Code || error?.code,
                statusCode: error?.$metadata?.httpStatusCode,
                name: error?.name,
                endpoint: `https://${spacesBucket}.${spacesEndpoint}`,
                key,
            }, null, 2));
            throw new ValidationError(`Falha ao fazer upload da imagem para o Spaces: ${error?.message ?? 'unknown'}`);
        }
    }

    /**
     * Delete a file from DigitalOcean Spaces
     */
    static async deleteFile(key: string): Promise<void> {
        if (!this.isConfigured()) {
            throw new ValidationError('DigitalOcean Spaces is not configured.');
        }

        try {
            const command = new DeleteObjectCommand({
                Bucket: spacesBucket,
                Key: key,
            });

            await s3Client.send(command);
        } catch (error) {
            console.error('[SpacesService] Delete error:', error);
            throw new ValidationError('Falha ao deletar a imagem do Spaces');
        }
    }

    /**
     * Check if a file exists in Spaces
     */
    static async fileExists(key: string): Promise<boolean> {
        if (!this.isConfigured()) {
            return false;
        }

        try {
            const command = new HeadObjectCommand({
                Bucket: spacesBucket,
                Key: key,
            });

            await s3Client.send(command);
            return true;
        } catch (error: any) {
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
    static async generateSignedUrl(key: string, expiresIn: number = 3600): Promise<string> {
        if (!this.isConfigured()) {
            throw new ValidationError('DigitalOcean Spaces is not configured.');
        }

        try {
            const command = new PutObjectCommand({
                Bucket: spacesBucket,
                Key: key,
            });

            const signedUrl = await getSignedUrl(s3Client, command, { expiresIn });
            return signedUrl;
        } catch (error) {
            console.error('[SpacesService] Signed URL generation error:', error);
            throw new ValidationError('Falha ao gerar URL assinada');
        }
    }

    /**
     * Extract the S3 key from a Spaces URL
     */
    static extractKeyFromUrl(url: string): string | null {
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
        } catch (error) {
            console.error('[SpacesService] Extract key error:', error);
            return null;
        }
    }

    /**
     * Get the public URL for a file (CDN if available, otherwise direct Spaces URL)
     */
    static getPublicUrl(key: string): string {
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
