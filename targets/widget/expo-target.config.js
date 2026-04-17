/** Expo/Apple Targets config for the home screen widget. */
module.exports = {
  type: 'widget',
  name: 'PrepWidget',
  colors: {
    $accent: '#d6b870',
    widgetBackground: '#17191d',
  },
  entitlements: {
    'com.apple.security.application-groups': ['group.com.trent.prep'],
  },
  deploymentTarget: '17.0',
};
