// Isolated-level regression fixture. Fresh-profile progression is tested separately.
module.exports = function savedLevelFixture() {
  const id = new URLSearchParams(location.search).get('level');
  if (!id || id === 'vesper-01' || id === 'vesper01') return;
  const profile = JSON.parse(localStorage.getItem('lanternfall-profile') || '{}');
  profile.unlocked = [...new Set(['vesper-01', ...(profile.unlocked || []), id])];
  localStorage.setItem('lanternfall-profile', JSON.stringify(profile));
};
