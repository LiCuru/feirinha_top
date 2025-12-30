import { getBrowserFamily } from '../src/utils/deviceInfo';
import { describe, it, expect } from '@jest/globals';

describe('getBrowserFamily', () => {
    it('should detect Chromium family for Chrome', () => {
        const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
        expect(getBrowserFamily(userAgent)).toBe('Chromium');
    });

    it('should detect Chromium family for Edge', () => {
        const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0';
        expect(getBrowserFamily(userAgent)).toBe('Chromium');
    });

    it('should detect Chromium family for Opera', () => {
        const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 OPR/106.0.0.0';
        expect(getBrowserFamily(userAgent)).toBe('Chromium');
    });

    it('should detect Gecko family for Firefox', () => {
        const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0';
        expect(getBrowserFamily(userAgent)).toBe('Gecko');
    });

    it('should detect WebKit family for Safari', () => {
        const userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15';
        expect(getBrowserFamily(userAgent)).toBe('WebKit');
    });

    it('should detect WebKit family for iOS Safari', () => {
        const userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
        expect(getBrowserFamily(userAgent)).toBe('WebKit');
    });

    it('should detect Trident family for Internet Explorer', () => {
        const userAgent = 'Mozilla/5.0 (Windows NT 10.0; WOW64; Trident/7.0; rv:11.0) like Gecko';
        expect(getBrowserFamily(userAgent)).toBe('Trident');
    });

    it('should return Unknown for unrecognized user agents', () => {
        const userAgent = 'UnknownBrowser/1.0';
        expect(getBrowserFamily(userAgent)).toBe('Unknown');
    });
});
