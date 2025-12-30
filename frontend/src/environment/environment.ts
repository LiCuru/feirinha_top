/// <reference types="vite/client" />
// API base resolution for the frontend.
// Rules (priority):
// 1) VITE_API_URL (recommended for dev/prod)
// 2) Legacy var ENDERECO_DE_REDE_DA_API (backward compatibility)
// 3) Fallback to window.location.origin (works if API is reverse-proxied behind the same origin)

const resolveApiBase = (): string => {
	// Preferred: Vite exposes only variables prefixed with VITE_
	const viteApi = import.meta.env.VITE_API_URL as string | undefined;
	if (viteApi && viteApi !== 'undefined') return viteApi;

	// Back-compat with older env name (not recommended)
		const envObj = import.meta.env as unknown as Record<string, unknown>;
		const legacy = envObj.ENDERECO_DE_REDE_DA_API as string | undefined;
	if (legacy && legacy !== 'undefined') return legacy;

	// Runtime fallback: same-origin. If running Vite on 5173 without a proxy, this will NOT reach the API.
	// In that case, set VITE_API_URL=http://localhost:3000 in a .env file.
	if (typeof window !== 'undefined') {
			if (window.location.port === '5173') {
				// Helpful hint in dev if misconfigured
				console.warn('[env] VITE_API_URL is not set. Defaulting to same-origin (5173). If your API runs on :3000, set VITE_API_URL=http://localhost:3000');
			}
		return window.location.origin;
	}

	// Final fallback (SSR or unusual envs)
	return '';
};

const ENDERECO_DE_REDE_DA_API = resolveApiBase();

export { ENDERECO_DE_REDE_DA_API };
export default ENDERECO_DE_REDE_DA_API;