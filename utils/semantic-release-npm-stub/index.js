// Stub for the unused @semantic-release/npm plugin.
//
// semantic-release installs @semantic-release/npm as a hard dependency, which
// in turn vendors the full npm CLI. npm's dependency tree carries unfixable
// audit advisories, so the plugin is replaced by this no-op. It is never loaded
// because `.releaserc.yaml` does not list it among the configured plugins;
// if you ever add @semantic-release/npm there, remove the `overrides` entry in
// package.json and install the real package first.
module.exports = {};
