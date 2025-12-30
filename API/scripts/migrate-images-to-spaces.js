#!/usr/bin/env node
/**
 * Migration script to move existing images from local storage to DigitalOcean Spaces
 * 
 * Usage:
 *   node migrate-images-to-spaces.js [--dry-run] [--batch-size=10]
 * 
 * Options:
 *   --dry-run       Simulate migration without actually uploading
 *   --batch-size=N  Process N images at a time (default: 10)
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('../src/generated/prisma');
const { SpacesService } = require('../dist/services/spacesService');

const prisma = new PrismaClient();

// Parse command line arguments
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const batchSizeArg = args.find(arg => arg.startsWith('--batch-size='));
const batchSize = batchSizeArg ? parseInt(batchSizeArg.split('=')[1]) : 10;

console.log('╔══════════════════════════════════════════════════════════════╗');
console.log('║     ECDE - Migrate Images to DigitalOcean Spaces            ║');
console.log('╚══════════════════════════════════════════════════════════════╝\n');

console.log(`Mode: ${dryRun ? '🔍 DRY RUN (no changes will be made)' : '🚀 LIVE (images will be migrated)'}`);
console.log(`Batch size: ${batchSize} images at a time\n`);

async function migrateImages() {
  try {
    // Check if Spaces is configured
    if (!SpacesService.isConfigured()) {
      console.error('❌ DigitalOcean Spaces is not configured!');
      console.error('Please set the following environment variables:');
      console.error('  - SPACES_ACCESS_KEY');
      console.error('  - SPACES_SECRET_KEY');
      console.error('  - SPACES_BUCKET');
      console.error('  - SPACES_ENDPOINT (optional)');
      console.error('  - SPACES_CDN_URL (optional)');
      process.exit(1);
    }

    const spacesConfig = SpacesService.getConfig();
    console.log('✅ Spaces Configuration:');
    console.log(`   Bucket: ${spacesConfig.bucket}`);
    console.log(`   Endpoint: ${spacesConfig.endpoint}`);
    console.log(`   Region: ${spacesConfig.region}`);
    console.log(`   CDN: ${spacesConfig.cdnEnabled ? spacesConfig.cdnUrl : 'Not configured'}\n`);

    // Get all images from database
    console.log('📊 Fetching images from database...');
    const images = await prisma.imagem.findMany({
      select: {
        id: true,
        imagem_url: true,
        mime_type: true,
      },
    });

    console.log(`Found ${images.length} images in database\n`);

    if (images.length === 0) {
      console.log('✅ No images to migrate!');
      return;
    }

    // Filter images that need migration (local URLs)
    const localImages = images.filter(img => {
      const isLocal = img.imagem_url.includes('/uploads/imagens/') && 
                     !img.imagem_url.includes(spacesConfig.bucket);
      return isLocal;
    });

    console.log(`📦 Images to migrate: ${localImages.length}`);
    console.log(`✓ Already on Spaces: ${images.length - localImages.length}\n`);

    if (localImages.length === 0) {
      console.log('✅ All images are already on Spaces!');
      return;
    }

    if (dryRun) {
      console.log('🔍 DRY RUN - Would migrate the following images:\n');
      localImages.forEach((img, idx) => {
        console.log(`${idx + 1}. ID: ${img.id}, URL: ${img.imagem_url}`);
      });
      console.log('\n✅ Dry run complete. Run without --dry-run to perform migration.');
      return;
    }

    // Perform migration
    const uploadDir = path.join(__dirname, '../public/uploads/imagens/');
    let successCount = 0;
    let failCount = 0;
    let skippedCount = 0;

    console.log('🚀 Starting migration...\n');

    // Process in batches
    for (let i = 0; i < localImages.length; i += batchSize) {
      const batch = localImages.slice(i, i + batchSize);
      console.log(`Processing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(localImages.length / batchSize)}...`);

      const batchPromises = batch.map(async (image) => {
        try {
          // Extract filename from URL
          const filename = path.basename(image.imagem_url);
          const filepath = path.join(uploadDir, filename);

          // Check if local file exists
          if (!fs.existsSync(filepath)) {
            console.log(`  ⚠️  ID ${image.id}: Local file not found (${filename}), skipping`);
            skippedCount++;
            return;
          }

          // Read file
          const fileBuffer = fs.readFileSync(filepath);

          // Upload to Spaces
          const spacesResult = await SpacesService.uploadFile({
            buffer: fileBuffer,
            filename: filename,
            mimetype: image.mime_type || 'image/jpeg',
            isPublic: true,
            folder: 'imagens',
          });

          // Update database with new URL
          const newUrl = spacesResult.cdnUrl || spacesResult.url;
          await prisma.imagem.update({
            where: { id: image.id },
            data: { imagem_url: newUrl },
          });

          console.log(`  ✅ ID ${image.id}: ${filename} → ${newUrl}`);
          successCount++;

          // Optional: Delete local file after successful upload
          // Uncomment the following lines if you want to clean up local files
          // fs.unlinkSync(filepath);
          // console.log(`  🗑️  Deleted local file: ${filename}`);

        } catch (error) {
          console.error(`  ❌ ID ${image.id}: Migration failed - ${error.message}`);
          failCount++;
        }
      });

      await Promise.all(batchPromises);
    }

    console.log('\n╔══════════════════════════════════════════════════════════════╗');
    console.log('║                    Migration Complete!                       ║');
    console.log('╚══════════════════════════════════════════════════════════════╝\n');
    console.log(`✅ Successfully migrated: ${successCount}`);
    console.log(`❌ Failed: ${failCount}`);
    console.log(`⚠️  Skipped (file not found): ${skippedCount}`);
    console.log(`📊 Total processed: ${localImages.length}\n`);

    if (failCount > 0) {
      console.log('⚠️  Some images failed to migrate. Check the error messages above.');
      console.log('You can re-run this script to retry failed migrations.\n');
    }

    if (successCount > 0) {
      console.log('💡 Next steps:');
      console.log('1. Verify images are accessible from Spaces URLs');
      console.log('2. Test image upload/delete functionality');
      console.log('3. Optionally, uncomment the cleanup code to delete local files');
      console.log('4. Update your backup strategy to include Spaces\n');
    }

  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run migration
migrateImages()
  .then(() => {
    console.log('✅ Migration script completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Migration script error:', error);
    process.exit(1);
  });
