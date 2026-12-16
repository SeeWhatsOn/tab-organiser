import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Tab Overdrive',
    // Nothing is granted up front. The settings page asks for one server address at a time.
    optional_host_permissions: ['http://*/*', 'https://*/*'],
    permissions: ['tabs', 'tabGroups', 'storage', 'bookmarks', 'notifications'],
  },
});
