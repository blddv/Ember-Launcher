// Публичный снимок настроек для renderer: секреты авторизации остаются в main.
const { publicAccount } = require('./secure');
const EDITABLE = new Set([
  'ram', 'javaPath', 'jvmArgs', 'gcPreset', 'width', 'height', 'fullscreen',
  'closeOnLaunch', 'showLogOnLaunch', 'hideOnClose', 'rustPlayerName', 'animations',
  'curseforgeKey', 'githubToken', 'language', 'perf', 'orangeVisuals',
]);
function publicSettings(data, active) {
  const result = { ...data };
  result.accounts = (Array.isArray(data.accounts) ? data.accounts : []).map(publicAccount);
  result.account = publicAccount(active);
  delete result.accountsSecure;
  delete result.accountSecure;
  delete result.clientToken;
  return result;
}
function editableSettings(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return {};
  return Object.fromEntries(Object.entries(patch).filter(([key]) => EDITABLE.has(key)));
}
module.exports = { publicSettings, editableSettings };
