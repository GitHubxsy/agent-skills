# Vendored HyperFrames skills

These three folders are copies of the HyperFrames agent skills, bundled so that this skill works
without installing anything else:

- `hyperframes/` — the render contract, the work loop, and the references (format, motion, review, sound, captions…)
- `hyperframes-cli/` — the CLI by job (check, snapshot, preview, render…)
- `hyperframes-core/` — the composition contract in detail

Source: https://github.com/heygen-com/hyperframes — © HeyGen, licensed under the Apache License 2.0
(see `LICENSE` in this folder). Copied in December 2026 from the skills installed on the author's machine, and used with CLI 0.10.15.

Changes made to the copies:

- each `SKILL.md` is renamed to `SKILL.vendored.md`, so an agent host does not register it as a
  separate skill; the content is unchanged;
- `hyperframes/assets/frame-presets/` and the `*.test.mjs` files are left out (not used by this series).

The HyperFrames CLI itself is not bundled: it is fetched by `npx --yes hyperframes@0.10.15 …` the first
time a command runs (needs Node.js 22+ and network access once). To move to a newer CLI, change the
version in the project's `package.json` and in the commands, and refresh these folders from the same release.
