// src/services/infra/spacesService.ts
import { S3Client, PutObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ValidationError } from '../../middleware/errorHandler';

// Object storage config — S3-compatible: DigitalOcean Spaces or Cloudflare R2.
// Accept a bare host, a full URL, or one with a stray trailing path (e.g.
// "<acct>.r2.cloudflarestorage.com/feirinha-bucket"). We only want the HOST:
// the bucket is addressed separately via SPACES_BUCKET, and with path-style a
// leftover path here gets prepended to every key (bucket name ends up doubled
// into the object key, so the public CDN URL 404s). Strip protocol AND path.
const spacesEndpoint = (process.env.SPACES_ENDPOINT || 'nyc3.digitaloceanspaces.com')
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
// Cloudflare R2 is S3-compatible but differs from Spaces in three ways:
//   1. no per-object ACLs (public access is bucket-level / via custom domain),
//   2. the region must be 'auto',
//   3. objects are NOT served from the S3 API endpoint — public delivery is via
//      the bucket's r2.dev URL or a custom domain (SPACES_CDN_URL).
// Detected from the endpoint so no extra env/secret wiring is needed.
const isR2 = /r2\.cloudflarestorage\.com/i.test(spacesEndpoint);
const spacesRegion = process.env.SPACES_REGION || (isR2 ? 'auto' : 'nyc3');
const spacesBucket = process.env.SPACES_BUCKET || 'ecde-images';
const spacesAccessKey = process.env.SPACES_ACCESS_KEY;
const spacesSecretKey = process.env.SPACES_SECRET_KEY;
const spacesCdnUrl = process.env.SPACES_CDN_URL; // CDN / public base URL (required for R2)

// Validate required environment variables
if (!spacesAccessKey || !spacesSecretKey) {
    console.warn('[SpacesService] WARNING: SPACES_ACCESS_KEY or SPACES_SECRET_KEY not configured. Object storage will not work.');
}
if (isR2 && !spacesCdnUrl) {
    console.warn("[SpacesService] WARNING: R2 endpoint detected but SPACES_CDN_URL is unset — uploaded images will have no publicly reachable URL. Set it to the bucket's r2.dev URL or a custom domain.");
}

// Initialize the S3 client for the object store (Spaces or R2).
const s3Client = new S3Client({
    endpoint: `https://${spacesEndpoint}`,
    region: spacesRegion,
    credentials: spacesAccessKey && spacesSecretKey ? {
        accessKeyId: spacesAccessKey,
        secretAccessKey: spacesSecretKey,
    } : undefined,
    // R2 requires path-style (<acct>.r2.cloudflarestorage.com/<bucket>/<key>).
    // Its TLS cert is a single-level wildcard (*.r2.cloudflarestorage.com), so
    // virtual-hosted-style (<bucket>.<acct>.r2.cloudflarestorage.com) fails the
    // TLS handshake with "alert 40 / handshake failure". DO Spaces uses
    // virtual-hosted-style, so only force path-style for R2.
    forcePathStyle: isR2,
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
                // R2 has no per-object ACLs (it rejects/ignores the header);
                // public access there is bucket-level. Only send ACL for Spaces.
                ...(isR2 ? {} : { ACL: isPublic ? 'public-read' : 'private' }),
                Metadata: {
                    'uploaded-at': new Date().toISOString(),
                },
            });

            await s3Client.send(command);

            // Public URL: CDN / custom domain when configured (always the case for
            // R2), otherwise the direct Spaces virtual-hosted URL.
            const url = this.getPublicUrl(key);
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
