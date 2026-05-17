const { override } = require('customize-cra');

module.exports = override(
  (config, env) => {
    if (config.devServer) {
      config.devServer.allowedHosts = 'all';
    }
    return config;
  }
);