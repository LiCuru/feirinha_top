/**
 * Collects device information for security and session tracking
 * Matches device_detail table schema in database exactly
 */

export interface DeviceInfo {
  fingerprint_hash: string;
  MAC_address?: string;
  user_agent: string;
  device_type: string;
  screen_resolution: string;
  screen_color_depth: number;
  pixel_ratio: number;
  installed_fonts_hash?: string;
  webgl_renderer?: string;
}

/**
 * Collects device information from browser APIs
 */
export async function collectDeviceInfo(): Promise<DeviceInfo> {
  const components: string[] = [];

  // User Agent
  const userAgent = navigator.userAgent;
  components.push(userAgent);

  // Device type detection
  const deviceType = getDeviceType();
  components.push(deviceType);

  // Screen information
  const screenResolution = getScreenResolution();
  const screenColorDepth = window.screen.colorDepth;
  const pixelRatio = window.devicePixelRatio || 1;
  components.push(screenResolution, screenColorDepth.toString(), pixelRatio.toString());

  // WebGL renderer (optional)
  let webglRenderer: string | undefined;
  try {
    webglRenderer = await getWebGLRenderer();
    if (webglRenderer) {
      components.push(webglRenderer);
    }
  } catch (error) {
    console.warn('Failed to get WebGL renderer:', error);
  }

  // Installed fonts hash (optional)
  let installedFontsHash: string | undefined;
  try {
    const installedFonts = await getInstalledFonts();
    if (installedFonts && installedFonts.length > 0) {
      const fontsString = installedFonts.sort().join(',');
      installedFontsHash = await hashString(fontsString);
      components.push(installedFontsHash);
    }
  } catch (error) {
    console.warn('Failed to get installed fonts:', error);
  }

  // Generate fingerprint hash
  const fingerprintString = components.join('|');
  const fingerprintHash = await hashString(fingerprintString);

  return {
    fingerprint_hash: fingerprintHash,
    user_agent: userAgent,
    device_type: deviceType,
    screen_resolution: screenResolution,
    screen_color_depth: screenColorDepth,
    pixel_ratio: pixelRatio,
    installed_fonts_hash: installedFontsHash,
    webgl_renderer: webglRenderer,
  };
}

function getDeviceType(): string {
  const ua = navigator.userAgent;
  if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
    return 'tablet';
  }
  if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(ua)) {
    return 'mobile';
  }
  return 'desktop';
}

function getScreenResolution(): string {
  return `${window.screen.width}x${window.screen.height}`;
}

async function getWebGLRenderer(): Promise<string | undefined> {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return undefined;
    
    const debugInfo = (gl as any).getExtension('WEBGL_debug_renderer_info');
    if (!debugInfo) return undefined;
    
    return (gl as any).getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
  } catch {
    return undefined;
  }
}

async function getInstalledFonts(): Promise<string[]> {
  const baseFonts = ['monospace', 'sans-serif', 'serif'];
  const testFonts = [
    'Arial', 'Verdana', 'Times New Roman', 'Courier New', 'Georgia', 'Palatino',
    'Garamond', 'Bookman', 'Comic Sans MS', 'Trebuchet MS', 'Impact'
  ];
  
  const detectedFonts: string[] = [];
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return detectedFonts;
  
  const testString = 'mmmmmmmmmmlli';
  const testSize = '72px';
  
  const baseFontWidths: { [key: string]: number } = {};
  for (const baseFont of baseFonts) {
    context.font = `${testSize} ${baseFont}`;
    baseFontWidths[baseFont] = context.measureText(testString).width;
  }
  
  for (const testFont of testFonts) {
    let detected = false;
    for (const baseFont of baseFonts) {
      context.font = `${testSize} '${testFont}', ${baseFont}`;
      const width = context.measureText(testString).width;
      if (width !== baseFontWidths[baseFont]) {
        detected = true;
        break;
      }
    }
    if (detected) {
      detectedFonts.push(testFont);
    }
  }
  
  return detectedFonts;
}

async function hashString(str: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(str);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}
