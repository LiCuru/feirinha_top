/**
 * Captcha Verification Service
 * Verifies Cloudflare Turnstile captcha tokens
 */

interface TurnstileResponse {
  success: boolean;
  challenge_ts?: string;
  hostname?: string;
  'error-codes'?: string[];
  action?: string;
  cdata?: string;
}

/**
 * Verifies a Cloudflare Turnstile captcha token
 * @param token The captcha token from the frontend
 * @param remoteip Optional IP address of the user
 * @returns Promise<boolean> True if verification successful
 */
export async function verifyCaptcha(token: string, remoteip?: string): Promise<boolean> {
  const secretKey = process.env.TURNSTILE_SECRET_KEY;

  // In development/test mode, accept dummy tokens
  if (process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'development' || !secretKey) {
    console.warn('CAPTCHA verification skipped (development/test mode or no secret key configured)');
    return true;
  }

  try {
    const formData = new URLSearchParams();
    formData.append('secret', secretKey);
    formData.append('response', token);
    if (remoteip) {
      formData.append('remoteip', remoteip);
    }

    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: formData,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });

    const data: TurnstileResponse = await response.json();

    if (!data.success) {
      console.error('Captcha verification failed:', data['error-codes']);
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error verifying captcha:', error);
    return false;
  }
}

/**
 * Validates captcha token presence and verifies it
 * @param token The captcha token
 * @param remoteip Optional IP address
 * @returns Promise<{valid: boolean; error?: string}>
 */
export async function validateCaptcha(
  token: string | undefined,
  remoteip?: string
): Promise<{ valid: boolean; error?: string }> {
  // Skip in test/development mode
  if (process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'development') {
    return { valid: true };
  }

  if (!token) {
    return { valid: false, error: 'Verificação de segurança ausente' };
  }

  const isValid = await verifyCaptcha(token, remoteip);
  
  if (!isValid) {
    return { valid: false, error: 'Verificação de segurança falhou. Por favor, tente novamente' };
  }

  return { valid: true };
}
