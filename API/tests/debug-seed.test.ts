// tests/debug-seed.test.ts
import { TestSetup } from './setup';
import { describe, it, expect, beforeEach } from '@jest/globals';

describe('Debug seedTestData', () => {
  let testData: any;

  beforeEach(async () => {
    console.log('[DEBUG] Before clearDatabase');
    await TestSetup.clearDatabase();
    console.log('[DEBUG] After clearDatabase');
    
    console.log('[DEBUG] Before seedTestData');
    testData = await TestSetup.seedTestData();
    console.log('[DEBUG] After seedTestData, testData:', JSON.stringify(testData, null, 2));
  });

  it('should have usuario in testData', () => {
    console.log('[DEBUG] In test, testData:', testData);
    console.log('[DEBUG] testData keys:', Object.keys(testData || {}));
    console.log('[DEBUG] testData.users length:', testData?.users?.length);
    
    expect(testData).toBeDefined();
    expect(testData.users).toBeDefined();
    expect(testData.users.length).toBeGreaterThan(0);
    expect(testData.users[0].email).toBeDefined();
  });
});
