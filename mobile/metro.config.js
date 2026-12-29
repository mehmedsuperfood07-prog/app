const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// The dates, discounts, search and shop types are the website's own files (../lib), so the two
// can't drift apart. They import nothing, so nothing else of the site comes along.
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, "../lib"), path.resolve(__dirname, "../public")];

// Files outside this folder (the logo) find React Native here too.
config.resolver.nodeModulesPaths = [path.join(__dirname, "node_modules")];

module.exports = config;
