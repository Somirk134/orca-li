module.exports = {
  // These never change native code but would force a dev-client rebuild: package.json scripts,
  // .gitignore, and the version/build numbers that release bump PRs and fastlane rewrite.
  sourceSkips: ['PackageJsonScriptsAll', 'GitIgnore', 'ExpoConfigVersions']
}
