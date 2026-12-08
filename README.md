<!--
SPDX-FileCopyrightText: Private Entrepreneur Vitalii Boiko
SPDX-License-Identifier: MIT
License: see LICENSE in the repository root.
-->

# Magento 2 Seq logging and instrumentation

[![Integration CI](https://github.com/VitaliyBoyko/magento-seq/actions/workflows/integration.yml/badge.svg)](https://github.com/VitaliyBoyko/magento-seq/actions/workflows/integration.yml)
![Playwright integration tests](.github/badges/playwright.svg)
![PHP line coverage](.github/badges/php.svg)
![JavaScript statement coverage](.github/badges/js.svg)
![Template executable line coverage](.github/badges/templates.svg)

`vitaliyboyko/magento-seq` forwards Magento Monolog records and custom PHP/JavaScript events to [Seq](https://datalust.co/seq) as structured CLEF logs. Use it to inspect local request flow and debug modules from one event stream. This module is for local development only.

Do not install this in production. It is meant for developer machines where you want Magento logs and ad hoc instrumentation to flow into Seq without patching the project codebase.

## What is Seq

Seq is a structured log and event server built for fast debugging. Instead of digging through flat text files, you send events with properties and then filter, search, and correlate them in a UI that is much better suited for tracing application behavior.

For local development, that is especially useful because you can inspect request flow, custom instrumentation, and Magento logs in one place with timestamps, levels, and payload fields intact.

## Custom instrumentation and AI-assisted debugging

Use the PHP service or `window.devSeq` helper below to record application events with structured context. You choose the event names and fields; the module does not automatically capture LLM prompts, responses or token usage. The [Seq MCP plugin](https://github.com/VitaliyBoyko/seq-intellij-mcp) lets a connected assistant query those events through the IDE.

<table align="center" style="border-collapse: collapse; width: 100%; text-align: center;">
  <tbody>
    <tr style="background-color: #f9f9f9;">
      <td style="padding: 20px;">
        <h3 style="margin: 10px 0;">Support the Project</h3>
        <p>If this module is useful in your local Magento workflow, consider buying the contributor a coffee:</p>
        <a href="https://buymeacoffee.com/vitalii_b" style="text-decoration: none; color: inherit;">
<pre style="display: inline-block; margin: 10px 0; font-family: monospace;">
    ( (
     ) )
  ........
  |      |]
  \      /
   `----'
 Buy Me a Coffee
</pre>
        </a>
      </td>
    </tr>
  </tbody>
</table>

## What it does

- mirrors Magento Monolog records to Seq
- exposes a backend instrumentation service for custom events
- exposes a frontend helper as `window.devSeq`
- exposes an anonymous REST API endpoint for storefront event collection
- provides admin config for Seq host / URL and optional password / API key

## Good companion plugin for IntelliJ IDEs

If you use JetBrains IDEs, [`Seq MCP`](https://plugins.jetbrains.com/plugin/31358-seq-mcp) is a strong fit to use together with this module.

This Magento module is responsible for getting Magento logs and custom instrumentation into Seq. The JetBrains plugin complements that by exposing Seq-focused tools inside the IDE through JetBrains' built-in MCP server, so an AI assistant connected to your IDE can inspect the Seq data produced by this module while you work on the project.

Together, they make a practical local workflow for Magento AI debugging: Magento emits structured events to Seq, and the IDE-side MCP integration makes those events easier to explore from within the development environment.

## Installation

Requirements: PHP satisfying the constraint in [composer.json](composer.json), the cURL extension, an existing Magento 2 installation and a reachable Seq server.

Install the module:

```bash
composer require --dev vitaliyboyko/magento-seq
```

Then enable it in Magento:

```bash
bin/magento module:enable VitaliiBoiko_Seq
bin/magento setup:upgrade
bin/magento cache:flush
```

## Integration tests and coverage

GitHub Actions runs the MageLens Playwright suite on Magento Open Source 2.4.7-p10, 2.4.8-p5, and 2.4.9, and on Mage-OS 4.1.0. Each job uploads its coverage results. The tests use a local HTTP receiver to verify the Seq ingest URL, CLEF payloads, and API-key header. Focused browser tests also load the standalone RequireJS component and verify its beacon and fetch behavior.

With Docker Compose, Git, cURL, and Python 3 available, run the Mage-OS suite locally and refresh the README badge images:

```bash
bash Test/MageLens/run.sh --coverage --update-readme
```

The script prints the directory under `.magelens/` that contains the report. Leave out `--update-readme` for a coverage-only run. Set `SEQ_TEST_PLATFORM`, `SEQ_TEST_VERSION`, and the image overrides shown in the [workflow](.github/workflows/integration.yml) to run another matrix entry.

After the full CI matrix passes on a same-repository pull request, GitHub Actions commits any changed Mage-OS badge images to the PR branch as a separate commit marked `[skip ci]`. Fork pull requests receive coverage artifacts and can refresh the badges with the command above.

## Admin config

After install, configure the module in:

`Stores -> Configuration -> Advanced -> Seq (Local Dev)`

Fields:

- `Enabled`
- `Seq Host / URL`
- `Password / API Key`

If the password field is filled, the module sends it as an `X-Seq-ApiKey` header.

If you enter only the Seq host, the module automatically sends to `/api/events/raw?clef`.

The config field is validated on save. It accepts either a plain Seq host such as `http://seq:80`, or the exact raw CLEF endpoint. Magento also performs a live HTTP check against the Seq server during save and shows an admin error if the server is unreachable.

## Backend usage

Inject `VitaliiBoiko\Seq\Api\InstrumentationInterface` and call `log()`:

```php
<?php

declare(strict_types=1);

use VitaliiBoiko\Seq\Api\InstrumentationInterface;

class Example
{
    public function __construct(
        private readonly InstrumentationInterface $instrumentation
    ) {
    }

    public function execute(): void
    {
        $this->instrumentation->log(
            'custom.backend.event',
            ['quote_id' => 123],
            'Info'
        );
    }
}
```

## Frontend usage

When the module is enabled, `window.devSeq` is available on storefront and admin pages:

```js
window.devSeq.debug('custom.frontend.event', { quoteId: 123 });
window.devSeq.info('custom.frontend.event', { step: 'payment' });
window.devSeq.warn('custom.frontend.event', { state: 'unexpected' });
window.devSeq.error('custom.frontend.event', { reason: 'request failed' });
```

Frontend events are posted to Magento through the REST API and relayed server-side to Seq, so the Seq URL and password do not need to be exposed to the browser.

## Seq container setup

You still need a running Seq instance for the module to send events anywhere.

Example Docker Compose service:

```yaml
seq:
  image: datalust/seq:latest
  restart: unless-stopped
  environment:
    - ACCEPT_EULA=Y
    - SEQ_FIRSTRUN_NOAUTHENTICATION=true
  ports:
    - "5341:80"
    - "5342:5341"
  volumes:
    - seqdata:/data
```

Example volume declaration:

```yaml
volumes:
  seqdata:
```

With that container running, a typical local Magento config value for `Seq Host / URL` is:

```text
http://host.docker.internal:5341
```

If Magento and Seq run in the same Docker Compose network, you can usually use:

```text
http://seq:80
```

You can still provide the full raw endpoint explicitly if you want:

```text
http://seq:80/api/events/raw?clef
```

## FAQ and troubleshooting

### Why do no events appear in Seq?

Forwarding is disabled by default. Enable it in [Admin config](#admin-config), verify the URL from the Magento PHP container, and check the API key. Delivery is best-effort: each event uses a synchronous HTTP request with a 300 ms connection timeout and an 800 ms total timeout, without a persistent retry queue.

### Is the Seq API key sent to the browser?

No. The browser posts to Magento's `/V1/vitaliiboiko-seq/collect` REST route; PHP adds the Seq API key server-side. That collection route allows anonymous requests, which is one reason this module is restricted to local development.

### Does the JavaScript helper work without RequireJS?

The bundled storefront and admin layouts initialize the helper through an inline script. The separately shipped RequireJS component is available as `VitaliiBoiko_Seq/js/bootstrap` for layouts that load it explicitly.

### Do I need the Seq MCP plugin?

No. You can browse events directly in Seq. [Seq MCP](https://github.com/VitaliyBoyko/seq-intellij-mcp) adds IDE-based searching and SQL queries for a connected AI assistant. The [Magento PhpStorm plugin](https://github.com/VitaliyBoyko/magento2-phpstorm-plugin) separately provides Magento code navigation and generators.

See the [changelog](CHANGELOG.md) and [report module issues here](https://github.com/VitaliyBoyko/magento-seq/issues) with the module version and a minimal event example.
