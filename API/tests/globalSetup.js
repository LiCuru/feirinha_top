const { execSync } = require('child_process');
const path = require('path');

module.exports = async function globalSetup() {
  const scriptPath = path.resolve(__dirname, '..', 'scripts', 'pretest.sh');
  console.log('\n[globalSetup] Resetting test database...');
  execSync(`bash "${scriptPath}"`, { stdio: 'inherit' });
  console.log('[globalSetup] Test database ready.\n');
};
