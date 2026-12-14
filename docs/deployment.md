# Deployment

- Pushing a tag `v*` runs the [Release action](../.github/workflows/release.yml). It builds with `pnpm build --no-deps` and attaches `retrofabrik-<tag>-node<version>-linux-x64.tar.gz` and its `.sha256` to the GitHub release of that tag. Running the action by hand builds the current branch and keeps the tarball as a workflow artifact for 14 days.
- The tarball holds `build/` (client assets), `dist/` (server bundles with node_modules bundled in) and `pnpm-lock.yaml`, by which the bundles find the folder that holds `.env`. The server needs nothing else from the repo, no pnpm and no node_modules, but it must run the Node major the tarball name gives, because `uWebSockets.js` is a native module built for it.
- To deploy, unpack the tarball next to the `.env` and run:
  - `node dist/preDeploy.js` once per release, for migrations and other DB setup
  - `node dist/web.js` for the web server, on `PORT`
  - `node dist/embedder.js`, only when `AI_EMBEDDER_WORKERS` is above 0
- Our servers are configured in the Salt repo (`states/parabol`).
