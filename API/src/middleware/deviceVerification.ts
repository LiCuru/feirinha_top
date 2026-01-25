import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface DeviceInfo {
  user_agent?: string;
  browser?: string;
  browser_version?: string;
  os?: string;
  os_version?: string;
  device_type?: string;
  device_model?: string;
  screen_resolution?: string;
  timezone?: string;
  language?: string;
  platform?: string;
}

/**
 * Middleware to verify device consistency for authenticated requests
 * Compares current device info with the device linked to the session
 */
export const verifyDevice = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    // Skip if no session (handled by auth middleware)
    const sessionId = req.session?.id;
    if (!sessionId) {
      return next();
    }

    // Collect current device info from request
    const currentDevice = collectDeviceInfo(req);

    // Get session with linked device details
    const session = await prisma.sessao.findUnique({
      where: { sessao_id: sessionId },
      include: {
        device_detail: true
      }
    });

    if (!session || !session.device_detail) {
      // No device linked - this shouldn't happen
      console.warn(`Session ${sessionId} has no device_detail linked`);
      return next();
    }

    // Compare device characteristics
    const riskScore = calculateDeviceRiskScore(
      currentDevice,
      session.device_detail
    );

    // Risk levels:
    // 0-2: Safe (minor variations like language/timezone)
    // 3-4: Suspicious (browser version change, screen resolution)
    // 5+: High risk (different browser, OS, or device type)

    if (riskScore >= 5) {
      // HIGH RISK - Force re-authentication
      await prisma.sessao.update({
        where: { sessao_id: sessionId },
        data: { revogada_em: new Date() }
      });

      // Log security event
      await prisma.user_activity_log.create({
        data: {
          usuario_id: session.usuario_id,
          tipo_acao: 'device_mismatch_high_risk',
          detalhes: JSON.stringify({
            expected: session.device_detail,
            received: currentDevice,
            riskScore
          }),
          ip_address: req.ip || req.socket.remoteAddress || 'unknown',
          user_agent: req.headers['user-agent'] || 'unknown'
        }
      });

      return res.status(401).json({
        error: 'Device verification failed',
        message: 'Your session has been revoked due to device mismatch. Please log in again.',
        code: 'DEVICE_MISMATCH'
      });
    }

    if (riskScore >= 3) {
      // MEDIUM RISK - Log warning but allow
      await prisma.user_activity_log.create({
        data: {
          usuario_id: session.usuario_id,
          tipo_acao: 'device_mismatch_warning',
          detalhes: JSON.stringify({
            expected: session.device_detail,
            received: currentDevice,
            riskScore
          }),
          ip_address: req.ip || req.socket.remoteAddress || 'unknown',
          user_agent: req.headers['user-agent'] || 'unknown'
        }
      });

      // Add warning header
      res.setHeader('X-Device-Warning', 'Device characteristics changed');
    }

    // Attach device info to request for later use
    (req as any).deviceInfo = currentDevice;
    (req as any).deviceRiskScore = riskScore;

    next();
  } catch (error) {
    console.error('Device verification error:', error);
    // Don't block request on verification error
    next();
  }
};

/**
 * Collect device information from request headers
 */
function collectDeviceInfo(req: Request): DeviceInfo {
  const userAgent = req.headers['user-agent'] || '';
  
  return {
    user_agent: userAgent,
    browser: req.headers['sec-ch-ua'] as string,
    browser_version: extractBrowserVersion(userAgent),
    os: req.headers['sec-ch-ua-platform'] as string || extractOS(userAgent),
    device_type: req.headers['sec-ch-ua-mobile'] === '?1' ? 'mobile' : 'desktop',
    screen_resolution: req.headers['x-screen-resolution'] as string,
    timezone: req.headers['x-timezone'] as string,
    language: req.headers['accept-language']?.split(',')[0],
    platform: req.headers['sec-ch-ua-platform'] as string
  };
}

/**
 * Calculate risk score based on device characteristic differences
 */
function calculateDeviceRiskScore(
  current: DeviceInfo,
  stored: any
): number {
  let score = 0;

  // Critical changes (high risk)
  if (current.browser && stored.browser && !similarBrowser(current.browser, stored.browser)) {
    score += 3; // Different browser
  }
  if (current.os && stored.os && current.os !== stored.os) {
    score += 3; // Different OS
  }
  if (current.device_type && stored.device_type && current.device_type !== stored.device_type) {
    score += 2; // Different device type
  }

  // Medium risk changes
  if (current.browser_version && stored.browser_version && 
      !similarVersion(current.browser_version, stored.browser_version)) {
    score += 1; // Browser version changed significantly
  }
  if (current.screen_resolution && stored.screen_resolution && 
      current.screen_resolution !== stored.screen_resolution) {
    score += 1; // Screen resolution changed
  }

  // Low risk changes (expected variations)
  if (current.timezone && stored.timezone && current.timezone !== stored.timezone) {
    score += 0.5; // Timezone changed (user traveling)
  }
  if (current.language && stored.language && current.language !== stored.language) {
    score += 0.5; // Language changed
  }

  return Math.round(score);
}

/**
 * Check if browsers are similar (e.g., "Chrome 120" vs "Chrome 121")
 */
function similarBrowser(browser1: string, browser2: string): boolean {
  const name1 = browser1.split(/[\s\/]/)[0].toLowerCase();
  const name2 = browser2.split(/[\s\/]/)[0].toLowerCase();
  return name1 === name2;
}

/**
 * Check if versions are similar (allow minor version differences)
 */
function similarVersion(version1: string, version2: string): boolean {
  const v1 = parseInt(version1.split('.')[0]);
  const v2 = parseInt(version2.split('.')[0]);
  return Math.abs(v1 - v2) <= 2; // Allow up to 2 major versions difference
}

/**
 * Extract browser version from user agent
 */
function extractBrowserVersion(userAgent: string): string | undefined {
  const match = userAgent.match(/(?:Chrome|Firefox|Safari|Edge)\/(\d+)/);
  return match ? match[1] : undefined;
}

/**
 * Extract OS from user agent
 */
function extractOS(userAgent: string): string | undefined {
  if (userAgent.includes('Windows')) return 'Windows';
  if (userAgent.includes('Mac')) return 'macOS';
  if (userAgent.includes('Linux')) return 'Linux';
  if (userAgent.includes('Android')) return 'Android';
  if (userAgent.includes('iOS') || userAgent.includes('iPhone')) return 'iOS';
  return undefined;
}

/**
 * Middleware to update device info periodically (optional)
 * Call this on specific actions like profile updates
 */
export const updateDeviceInfo = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const sessionId = req.session?.id;
    if (!sessionId) {
      return next();
    }

    const currentDevice = collectDeviceInfo(req);
    const session = await prisma.sessao.findUnique({
      where: { sessao_id: sessionId },
      select: { device_detail_id: true }
    });

    if (session?.device_detail_id) {
      // Update device details with current info
      await prisma.device_detail.update({
        where: { device_detail_id: session.device_detail_id },
        data: {
          user_agent: currentDevice.user_agent,
          browser: currentDevice.browser,
          browser_version: currentDevice.browser_version,
          os: currentDevice.os,
          os_version: currentDevice.os_version,
          device_type: currentDevice.device_type,
          screen_resolution: currentDevice.screen_resolution,
          timezone: currentDevice.timezone,
          language: currentDevice.language,
          platform: currentDevice.platform,
          last_seen: new Date()
        }
      });
    }

    next();
  } catch (error) {
    console.error('Update device info error:', error);
    next();
  }
};
