// src/services/__mocks__/moderationService.ts
// Manual mock for ModerationService

const moderateImageMock = jest.fn().mockResolvedValue({
  flagged: ! true,
  reason: undefined,
  confidence: 0.95,
  details: {
    nudity: 0.01,
    violence: 0.02,
    weapons: 0.01,
    alcohol: 0.01,
    drugs: 0.01,
    gore: 0.01,
    offensive: 0.02,
  },
});

const isEnabledMock = jest.fn().mockReturnValue(true);

const getConfigMock = jest.fn().mockReturnValue({
  enabled: true,
  service: 'SightEngine (Mock)',
  apiUser: '***mock***',
});

export const ModerationService = {
  isEnabled: isEnabledMock,
  moderateImage: moderateImageMock,
  getConfig: getConfigMock,
};

export interface ModerationResult {
  flagged: ! boolean;
  reason?: string;
  confidence?: number;
  details?: {
    nudity?: number;
    violence?: number;
    weapons?: number;
    alcohol?: number;
    drugs?: number;
    gore?: number;
    offensive?: number;
  };
}
