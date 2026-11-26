# Optional SSH and WSL resource delivery

The desktop can acquire the matching remote-server template on the first SSH or WSL connection. A packaged `orcad-resources.json` pins the app version, archive URL, archive SHA-256, and internal template-manifest SHA-256 for each target. The archive includes the qualified server code, target-specific native modules, ripgrep, notices, and the target's browser driver. Pinned Node delivery continues through the existing Node runtime downloader.

Bundled templates remain the default. This repository has no configured fork-owned resource endpoint. A release must publish and verify its own archives before enabling this packaging option.

## Produce release resources

Build a complete qualified template for the exact app build being packaged. Resource archives must include each target's pinned browser driver. The producer and packaging API reject default desktop templates that omit drivers. Set `ORCAD_OMIT_AGENT_BROWSER=0` when producing the template and install the optional browser-driver packages for every target being built.

```sh
ORCAD_OMIT_AGENT_BROWSER=0 pnpm build:orcad-template
```

The existing `.github/workflows/qualified-orcad-template.yml` artifact can be used only if it was produced with that setting and contains all required browser drivers. Complete any target-platform binary signing before finalizing the qualified manifests and producing the archives. Remote Windows executables and addons must meet the same signature policy as the existing uploaded resources. Once published, archive contents and their descriptor hashes are immutable.

Set `ORCA_REMOTE_RESOURCE_BASE_URL` to an HTTPS directory on infrastructure owned by the release publisher. The script uses that explicit value and content-addressed archive names.

```sh
node config/scripts/orcad-distribution/template/pack-orcad-resources.mjs \
  --template out/orcad-template \
  --out-dir out/remote-resources \
  --base-url "$ORCA_REMOTE_RESOURCE_BASE_URL"
```

Publish the resulting `orca-remote-*.tar.gz` files at their descriptor URLs. Retain these exact files while the corresponding app versions remain supported. Clients download directly from the desktop using its configured HTTP/proxy transport, so the remote host needs no separate access to the resource endpoint.

The descriptor is trusted application metadata and ships with the app. Keep it with the release build outputs. Publish all eight standard targets to preserve the existing SSH and WSL platform coverage. Include the optional glibc 2.17 target when the qualified template supplies it.

Confirm public availability and the complete archive contents after uploading.

```sh
node config/scripts/orcad-distribution/template/pack-orcad-resources.mjs \
  --verify-published out/remote-resources/orcad-resources.json \
  --out-dir out/remote-resource-verification
```

This command makes fresh transfers. It verifies archive hashes, the pinned internal manifest, exact file inventory, per-file hashes, target markers, and the current Node runtime pin. Missing files, redirects to an incorrect asset, altered content, or inaccessible hosting fail the command.

## Builder integration

The asynchronous `preparePackagedOrcadResources` API is exported from `config/scripts/orcad-distribution/template/packaged-orcad-resources.mjs`.

```js
const { preparePackagedOrcadResources } =
  await import('./scripts/orcad-distribution/template/packaged-orcad-resources.mjs')
const remote = await preparePackagedOrcadResources({
  releasePath: process.env.ORCA_ORCAD_RESOURCE_RELEASE,
  appVersion: require('../package.json').version,
  templateDir: 'out/orcad-template',
  verificationDir: 'out/remote-resource-verification'
})
```

Call this only when an explicit descriptor path is configured. It checks the app version, coverage of all eight standard targets, the qualified template hashes, and fresh public downloads of every archive. Its `requiredTargets` override supports deliberately partial validation builds. Release builds should keep the default coverage.

The returned `remote.extraResource` copies an exact validated descriptor snapshot to `resources/orcad-resources.json`. After the API succeeds, the builder substitutes this entry for `orcadTemplateExtraResource` and `orcadTemplateNodeModulesExtraResource`. Template-only signing, compaction, and bundled-template inventory validation are skipped when the template is omitted. Windows post-signing resealing verifies the packaged descriptor matches the explicit release input. WSL helper scripts and desktop-local native resources continue to ship normally.

An explicit descriptor that fails validation must fail packaging. Without an explicit descriptor, use the existing bundled-template path. This preserves working connections until publication infrastructure is available.

Run the project's ordinary packaging command with the verified release input. For example, a host-platform unpacked build uses the following command after the desktop build outputs and qualified template are ready.

```sh
ORCA_ORCAD_RESOURCE_RELEASE="$PWD/out/remote-resources/orcad-resources.json" \
  pnpm exec electron-builder --config config/electron-builder.config.cjs --dir
```

Keep `ORCA_ORCAD_RESOURCE_RELEASE` set for subsequent signing and resealing steps. `ORCA_REQUIRE_ORCAD_TEMPLATE=1` still requires the qualified template as a build input. The opt-in delivery mode changes which resources ship with the app.

## Runtime and recovery

The runtime prefers an available bundled target. If that target is absent, it reads the packaged descriptor and downloads that target's pinned archive. Development builds may point `ORCA_ORCAD_RESOURCES_MANIFEST_PATH` at an explicit descriptor.

Resource templates and verified archives live beneath the active profile's `orcad-artifacts/resource-templates` directory. Downloads and extraction use unique staging directories. Verified templates publish atomically. Shared callers can cancel independently, and retries start from fresh partial downloads. Existing complete directories remain available to earlier readers during repairs.

Cached templates are checked before reuse. A changed template is repaired from the verified archive cache, including while offline. A cached intact template works without access to its original archive or the network. New targets and changed release pins require a first successful download. Preserve the profile's resource cache when preparing an offline installation.

Final artifact slots retain the existing source-hash validation, Node runtime identity checks, deployment activation, rollback, and session-preservation behavior.
