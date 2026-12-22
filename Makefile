.DEFAULT_GOAL := build
.PHONY: install dev test build sign dry-run publish
PLATFORM ?= native
export PLATFORM

install:
	pnpm install --frozen-lockfile

dev:
	pnpm tauri dev --release

test:
	node --test scripts/release.test.mjs
	cargo test --release --locked --manifest-path src-tauri/Cargo.toml

build sign:
	node scripts/config.mjs $@
	pnpm tauri build --ci --config build-version.json -- --locked
	node scripts/assets.mjs $@

dry-run publish:
	node scripts/release.mjs $@
