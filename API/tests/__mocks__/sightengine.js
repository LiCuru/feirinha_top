// Mock for sightengine to avoid node-fetch ESM issues
module.exports = jest.fn().mockImplementation(() => ({
  check: jest.fn().mockResolvedValue({
    status: 'success',
    nudity: { raw: 0.01, partial: 0.01, safe: 0.98 },
    weapon: 0.01,
    alcohol: 0.01,
    drugs: 0.01,
    offensive: { prob: 0.01 }
  })
}));

module.exports.default = module.exports;
