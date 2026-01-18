/**
 * Consistent UUID generation for tests
 * Uses deterministic UUIDs based on incrementing numbers for reproducibility
 */

export function generateTestUUID(id: number): string {
  return `00000000-0000-4000-8000-${id.toString().padStart(12, '0')}`;
}

// Predefined test UUIDs for common scenarios
export const TEST_UUIDS = {
  USER_1: generateTestUUID(1),
  USER_2: generateTestUUID(2),
  USER_3: generateTestUUID(3),
  USER_4: generateTestUUID(4),
  USER_5: generateTestUUID(5),
  
  POST_1: generateTestUUID(101),
  POST_2: generateTestUUID(102),
  POST_3: generateTestUUID(103),
  POST_4: generateTestUUID(104),
  POST_5: generateTestUUID(105),
  
  IMAGE_1: generateTestUUID(201),
  IMAGE_2: generateTestUUID(202),
  IMAGE_3: generateTestUUID(203),
  
  SESSION_1: generateTestUUID(301),
  SESSION_2: generateTestUUID(302),
  SESSION_3: generateTestUUID(303),
  
  DEVICE_1: generateTestUUID(401),
  DEVICE_2: generateTestUUID(402),
  
  BLOCK_1: generateTestUUID(501),
  REPORT_1: generateTestUUID(601),
  LOG_1: generateTestUUID(701),
  PRECO_1: generateTestUUID(801),
};
