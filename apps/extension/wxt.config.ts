import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Tab Overdrive',
    // Nothing is granted up front. The settings page asks for one server address at a time.
    optional_host_permissions: ['http://*/*', 'https://*/*'],
    permissions: ['tabs', 'tabGroups', 'storage', 'bookmarks', 'notifications', 'alarms'],
    commands: {
      'toggle-autopilot-pause': {
        suggested_key: { default: 'Alt+Shift+P' },
        description: 'Pause Autopilot, or turn it back on',
      },
      // No keys by default. The user can set them at chrome://extensions/shortcuts.
      'pause-autopilot-hour': { description: 'Pause Autopilot for 1 hour' },
      'pause-autopilot-tomorrow': { description: 'Pause Autopilot until tomorrow at 8:00' },
    },
  },
});
