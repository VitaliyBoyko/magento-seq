<!--
SPDX-FileCopyrightText: Private Entrepreneur Vitalii Boiko
SPDX-License-Identifier: MIT
License: see LICENSE in the repository root.
-->

# Changelog

All notable changes to this project will be documented in this file.

## [2026.1.4] - 2026-12-20

### Changed

- Update the Mage-OS integration target and local harness default to 4.2.0 so fresh installations use supported predis dependencies without bypassing Composer security checks. Preserve the verified interceptor fingerprint and existing coverage assertions.
- Update the PHP 8.3 integration image to the December security release 8.3.38 with its verified multiarch digest.

## [2026.1.3] - 2026-12-08

### Added

- Added MageLens and Playwright integration tests for Magento Open Source 2.4.7-p10, 2.4.8-p5, and 2.4.9, and Mage-OS 4.1.0. The suite covers storefront events, REST collection, PHP instrumentation, and Monolog forwarding.
- Added per-platform coverage artifacts and automatic updates to the README coverage badges. Badge-only commits skip CI.

### Changed

- Released the module under the MIT license and expanded the README with setup and troubleshooting guidance.

### Fixed

- Removed explicit `curl_close()` calls from Seq delivery and connection validation to avoid deprecation notices on PHP 8.5.

## [2026.1.2] - 2026-04-26

### Added

- Added a root `SKILL.md` focused on using the module for Magento instrumentation rather than module maintenance.

### Changed

- The instrumentation skill now instructs agents to check for the `Seq MCP` toolset and use it to read back events from Seq when available.

## [2026.1.1] - 2026-04-25

### Fixed

- The RequireJS frontend bootstrap now sends browser event context as `contextJson`, matching the Magento Web API contract used by the collector endpoint.
- Frontend bootstrap event delivery is now consistent between the inline template bootstrap and the JavaScript module bootstrap.

### Changed

- README documentation now highlights the Seq MCP JetBrains plugin as a companion for inspecting Magento events in Seq from the IDE.
- Internal code documentation was expanded across the public service contracts, Seq client, config handling, and frontend bootstrap components.

## [2026.1.0] - 2026-04-19

Initial release of `vitaliyboyko/magento-seq`.

### Added

- Magento 2 module packaging and registration for local Seq instrumentation.
- Monolog mirroring to Seq, preserving log level, channel, and record context.
- Backend `InstrumentationInterface` service for custom structured events.
- Frontend `window.devSeq` helper for browser-side event collection.
- Anonymous storefront Web API endpoint for relaying frontend events through Magento.
- Admin configuration for enabling the module and setting the Seq host or raw CLEF endpoint.
- Optional password or API key support via the `X-Seq-ApiKey` header.
- Automatic normalization from a plain Seq host to `/api/events/raw?clef`.
- Validation of the configured Seq URL plus live reachability checks when saving admin config.

### Changed

- Storefront event collection now uses Magento Web API instead of the earlier approach.
- Installation and configuration documentation were expanded and clarified in the README.
