// Metro configuration for the pnpm monorepo. The QR engine and shared packages
// are consumed as TypeScript source from ../../packages, so Metro must watch the
// workspace root and resolve modules from both node_modules trees.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
// Hierarchical lookup stays enabled so pnpm's isolated package dependencies
// (resolved from the .pnpm store real paths) remain discoverable.

module.exports = config;
