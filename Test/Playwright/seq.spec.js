// SPDX-FileCopyrightText: Private Entrepreneur Vitalii Boiko
// SPDX-License-Identifier: MIT

const {randomUUID} = require('node:crypto');
const path = require('node:path');
const {test, expect} = require(path.join(process.cwd(), 'playwright/support.cjs'));

const collectUrl = '/rest/V1/vitaliiboiko-seq/collect';

async function expectEvent(message, event) {
    await expect.poll(async () => {
        const response = await fetch(`http://localhost:5341/events?message=${encodeURIComponent(message)}`);
        return response.json();
    }).toEqual([{
        apiKey: 'magelens-test-key',
        contentType: 'application/vnd.serilog.clef',
        newlineTerminated: true,
        event: expect.objectContaining({'@mt': message, '@t': expect.any(String), ...event})
    }]);
}

test('forwards storefront instrumentation through the Magento REST route', async ({page}) => {
    const id = randomUUID();
    const message = `integration.browser.${id}`;
    const marker = `/?seq-test=${id}`;
    const response = await page.goto(marker);
    expect(response.ok()).toBe(true);
    expect(await response.text()).not.toContain('magelens-test-key');
    await page.waitForFunction(() => typeof window.devSeq?.warn === 'function');

    await page.evaluate(event => window.devSeq.warn(event, {quoteId: 123}), message);
    await expectEvent(message, {
        '@l': 'Warning',
        context: {quoteId: 123},
        channel: 'frontend',
        source: 'frontend',
        request: expect.objectContaining({method: 'POST', area_code: 'webapi_rest'})
    });
});

test('preserves malformed context sent to the anonymous REST collector', async ({page}) => {
    const id = randomUUID();
    const raw = `{broken-${id}`;
    const response = await page.request.post(collectUrl, {
        data: {message: '   ', contextJson: raw, level: 'Debug'}
    });
    expect(response.ok()).toBe(true);
    expect(await response.json()).toBe(true);
    await expectEvent('frontend.event', {
        '@l': 'Debug',
        context: {raw_context: raw},
        channel: 'frontend',
        source: 'frontend'
    });
});

test('forwards the PHP instrumentation service and Magento Monolog records', async ({page}) => {
    const id = randomUUID();
    const response = await page.request.get(`/seqfixture/event/emit?id=${id}`);
    expect(response.ok()).toBe(true);
    expect(await response.json()).toBe(true);

    await expectEvent(`integration.backend.${id}`, {
        '@l': 'Info',
        channel: 'backend',
        source: 'instrumentation',
        context: {ordered_at: '2026-01-02T03:04:05+00:00', items: [1, 2]}
    });
    await expectEvent(`integration.monolog.${id}`, {
        '@l': 'Warning',
        channel: 'monolog',
        source: 'monolog',
        context: {attempt: 1},
        logger_channel: expect.any(String)
    });
});
