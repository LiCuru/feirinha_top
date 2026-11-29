/**
 * The client IP of a request.
 *
 * It is `req.ip` and nothing else. Express derives `req.ip` from the socket
 * address and the X-Forwarded-For chain, honouring ONLY the hops listed in
 * `trust proxy` (index.ts: Cloudflare's ranges + the private hop in front of
 * the API). That is the one place where "who do we believe" is decided.
 *
 * Headers are never read here. This function used to return
 * `CF-Connecting-IP` whenever a `CF-Ray` header was present — but both are
 * plain request headers: anyone reaching the origin without going through
 * Cloudflare could send them and pick a fresh IP per request, walking past
 * every IP rate limit and IP block, or getting someone else's IP blocked.
 * X-Real-IP / X-Forwarded-For were read the same way further down.
 */

import { Request } from 'express';

export function getClientIP(req: Request): string | undefined {
  return req.ip || req.socket?.remoteAddress;
}

/**
 * Check if the request is coming through Cloudflare proxy
 */
export function isCloudflareRequest(req: Request): boolean {
  if (!req.headers) return false;
  return !!(
    req.headers['cf-ray'] || 
    req.headers['cf-connecting-ip'] ||
    req.headers['cf-ipcountry']
  );
}

/**
 * Get Cloudflare-specific metadata if available
 */
export function getCloudflareMetadata(req: Request): {
  country?: string;
  region?: string;
  city?: string;
  timezone?: string;
  ray?: string;
} {
  if (!req.headers || !isCloudflareRequest(req)) {
    return {};
  }

  return {
    country: req.headers['cf-ipcountry'] as string | undefined,
    region: req.headers['cf-region'] as string | undefined,
    city: req.headers['cf-ipcity'] as string | undefined,
    timezone: req.headers['cf-timezone'] as string | undefined,
    ray: req.headers['cf-ray'] as string | undefined,
  };
}

/**
 * Cloudflare IP ranges for trust proxy validation
 * Update periodically from https://www.cloudflare.com/ips/
 */
export const CLOUDFLARE_IP_RANGES = [
  // IPv4
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  // IPv6 ranges (for completeness, though basic check might not use them)
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
  '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32'
];

/**
 * Check if an IP address is in a CIDR range
 */
function isIPInCIDR(ip: string, cidr: string): boolean {
  try {
    // Simple IPv4 CIDR check (for more robust implementation, use 'ip-address' or 'ipaddr.js' library)
    const [range, bits] = cidr.split('/');
    const maskBits = parseInt(bits, 10);
    
    // Convert IP addresses to 32-bit integers
    const ipInt = ipToInt(ip);
    const rangeInt = ipToInt(range);
    
    if (ipInt === null || rangeInt === null) return false;
    
    // Create mask
    const mask = -1 << (32 - maskBits);
    
    // Compare network portions
    return (ipInt & mask) === (rangeInt & mask);
  } catch {
    return false;
  }
}

/**
 * Convert IPv4 address to 32-bit integer
 */
function ipToInt(ip: string): number | null {
  // Handle IPv6-mapped IPv4 addresses (::ffff:192.168.1.1)
  if (ip.includes('::ffff:')) {
    ip = ip.split('::ffff:')[1];
  }
  
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  
  const nums = parts.map(p => parseInt(p, 10));
  if (nums.some(n => isNaN(n) || n < 0 || n > 255)) return null;
  
  return (nums[0] << 24) + (nums[1] << 16) + (nums[2] << 8) + nums[3];
}

/**
 * Check if IP is in Cloudflare's trusted IP ranges
 */
// RFC 1918 private ranges — internal load balancers, nginx, Docker/k8s networking
const PRIVATE_IP_RANGES = [
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
];

export function isTrustedProxy(ip: string | undefined): boolean {
  if (!ip) return false;

  // Strip IPv6-mapped IPv4 prefix for comparisons below
  const normalised = ip.startsWith('::ffff:') ? ip.slice(7) : ip;

  // Localhost
  if (normalised === '127.0.0.1' || ip === '::1') return true;

  // Internal/private network — nginx, Docker bridge, k8s node IPs, etc.
  for (const cidr of PRIVATE_IP_RANGES) {
    if (isIPInCIDR(normalised, cidr)) return true;
  }

  // Cloudflare edge nodes
  for (const cidr of CLOUDFLARE_IP_RANGES) {
    if (cidr.includes(':')) continue; // skip IPv6 ranges
    if (isIPInCIDR(normalised, cidr)) return true;
  }

  return false;
}

/**
 * Detect IP spoofing attempt
 * Returns detection result with details about the spoofing attempt
 */
export interface IPSpoofingDetection {
  spoofingDetected: boolean;
  socketIP: string;
  attemptedIP?: string;
  spoofedHeaders: string[];
  reason?: string;
}

/**
 * IP do socket capturado no INÍCIO da requisição (ver
 * `captureSocketIP`). `req.socket.remoteAddress` fica undefined depois que a
 * conexão fecha — e a checagem de spoofing também roda de forma assíncrona
 * na validação de sessão, às vezes já sem socket. Sem isso, um acesso pelo
 * túnel de dev (cloudflared → localhost) virava "Client from unknown".
 */
export function captureSocketIP(req: Request): void {
  const r = req as Request & { __socketIP?: string };
  if (!r.__socketIP) r.__socketIP = req.socket?.remoteAddress || undefined;
}

export function detectIPSpoofing(req: Request, socketIPOverride?: string): IPSpoofingDetection {
  const captured = (req as Request & { __socketIP?: string }).__socketIP;
  const socketIP = socketIPOverride || req.socket?.remoteAddress || captured || 'unknown';
  const spoofedHeaders: string[] = [];
  let attemptedIP: string | undefined;

  // Sem socket para comparar não há como acusar: "unknown" não é evidência
  // de nada (e só acontece quando a conexão já fechou).
  if (socketIP === 'unknown') {
    return { spoofingDetected: false, socketIP, spoofedHeaders: [], reason: 'socket indisponível' };
  }
  
  // Check if socket IP is trusted
  const isTrusted = isTrustedProxy(socketIP);
  
  // If from trusted proxy, no spoofing is happening (legitimate proxy)
  if (isTrusted) {
    return {
      spoofingDetected: false,
      socketIP,
      spoofedHeaders: [],
    };
  }
  
  // Check for proxy headers from untrusted source
  const xForwardedFor = req.headers['x-forwarded-for'];
  const xRealIP = req.headers['x-real-ip'];
  const cfConnectingIP = req.headers['cf-connecting-ip'];
  
  if (xForwardedFor) {
    spoofedHeaders.push('X-Forwarded-For');
    if (!attemptedIP) {
      attemptedIP = typeof xForwardedFor === 'string' 
        ? xForwardedFor.split(',')[0].trim() 
        : xForwardedFor[0];
    }
  }
  
  if (xRealIP) {
    spoofedHeaders.push('X-Real-IP');
    if (!attemptedIP) {
      attemptedIP = typeof xRealIP === 'string' ? xRealIP : xRealIP[0];
    }
  }
  
  if (cfConnectingIP) {
    spoofedHeaders.push('CF-Connecting-IP');
    if (!attemptedIP) {
      attemptedIP = typeof cfConnectingIP === 'string' ? cfConnectingIP : cfConnectingIP[0];
    }
  }
  
  const spoofingDetected = spoofedHeaders.length > 0;
  
  return {
    spoofingDetected,
    socketIP,
    attemptedIP,
    spoofedHeaders,
    reason: spoofingDetected 
      ? `Client from ${socketIP} attempted to spoof IP using headers: ${spoofedHeaders.join(', ')}${attemptedIP ? ` (claiming to be ${attemptedIP})` : ''}`
      : undefined,
  };
}

/**
 * Porta de ORIGEM da conexão de quem pede (2026-11-28). Só para IPv4.
 *
 * Por que guardar: muitas operadoras põem centenas de clientes atrás do MESMO
 * IPv4 público (CGNAT). Nesse caso o IP sozinho não aponta para ninguém; o
 * que distingue um cliente do outro, naquele instante, é a porta de origem.
 * Sem ela, um registro de acesso por IPv4 de operadora móvel serve de pouco
 * a uma investigação.
 *
 * De onde vem:
 *  • conexão direta com a API: a porta do próprio socket;
 *  • atrás de um proxy confiável (Cloudflare, nginx): o proxy é quem conhece
 *    a porta do cliente, e precisa ENTREGÁ-LA num cabeçalho — por padrão
 *    `x-client-port`, ou o nome em CLIENT_PORT_HEADER. Sem essa configuração
 *    no proxy, a porta fica vazia (a porta do socket seria a do proxy, que
 *    não diz nada, e por isso não é gravada).
 *
 * O cabeçalho só é lido quando o pedido chegou por um proxy confiável (o
 * Express aceitou um salto de X-Forwarded-For, o que só acontece para os
 * endereços de `trust proxy`). O proxy precisa SOBRESCREVER o cabeçalho,
 * não só acrescentar: um valor enviado pelo cliente não pode passar.
 *
 * A porta é um dado de registro: nenhuma regra de bloqueio ou limite a usa.
 */
function semPrefixoV4(ip: string): string {
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

export function getClientPort(req: Request): number | null {
  const ip = semPrefixoV4((getClientIP(req) ?? '').trim());
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return null;

  const valida = (v: unknown): number | null => {
    const n = typeof v === 'number' ? v : Number.parseInt(String(v ?? ''), 10);
    return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : null;
  };

  const doSocket = semPrefixoV4((req.socket?.remoteAddress ?? '').trim());
  if (doSocket && doSocket === ip) return valida(req.socket?.remotePort);

  const nome = (process.env.CLIENT_PORT_HEADER || 'x-client-port').toLowerCase();
  const bruto = req.headers?.[nome];
  return valida(Array.isArray(bruto) ? bruto[0] : bruto);
}
