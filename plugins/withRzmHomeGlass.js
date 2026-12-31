// Install the native Home backdrop views into Expo's generated Android project.
const { withDangerousMod, withMainApplication } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

function syncNativeFiles(platformProjectRoot) {
  const destination = path.join(platformProjectRoot, 'app', 'src', 'main', 'java', 'com', 'nataa', 'zyx', 'rzmglass');
  fs.mkdirSync(destination, { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'rzm-glass', 'RzmGlassPackage.kt'), path.join(destination, 'RzmGlassPackage.kt'));
}

module.exports = function withRzmHomeGlass(config) {
  config = withDangerousMod(config, ['android', (cfg) => {
    syncNativeFiles(cfg.modRequest.platformProjectRoot);
    return cfg;
  }]);
  return withMainApplication(config, (cfg) => {
    const marker = 'add(com.nataa.zyx.rzmglass.RzmGlassPackage())';
    if (cfg.modResults.language !== 'kt') throw new Error('RZM Home Glass requires a Kotlin MainApplication');
    if (!cfg.modResults.contents.includes(marker)) {
      const anchor = 'PackageList(this).packages.apply {';
      if (!cfg.modResults.contents.includes(anchor)) throw new Error('RZM Home Glass: package registration anchor not found');
      cfg.modResults.contents = cfg.modResults.contents.replace(anchor, `${anchor}\n          ${marker}`);
    }
    return cfg;
  });
};
module.exports.syncNativeFiles = syncNativeFiles;
