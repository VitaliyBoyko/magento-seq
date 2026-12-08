// SPDX-FileCopyrightText: Private Entrepreneur Vitalii Boiko
// SPDX-License-Identifier: MIT

const path = require('node:path');
const {test, expect} = require(path.join(process.cwd(), 'playwright/support.cjs'));

const endpoint = '/rest/V1/vitaliiboiko-seq/collect';

async function loadBootstrap(page) {
    const response = await page.goto('/?seq-component=1');
    expect(response.ok()).toBe(true);

    return page.evaluateHandle(() => new Promise((resolve, reject) => {
        window.require(['VitaliiBoiko_Seq/js/bootstrap'], resolve, reject);
    }));
}

test('the RequireJS component initializes once and sends all four log levels as JSON beacons', async ({page}) => {
    const bootstrap = await loadBootstrap(page);
    const result = await page.evaluate(async ({bootstrap, endpoint}) => {
        const beacons = [];
        navigator.sendBeacon = (url, body) => {
            beacons.push({url, body});
            return true;
        };
        delete window.devSeq;
        bootstrap({});
        const initializedWithoutEndpoint = Boolean(window.devSeq);

        bootstrap({collectUrl: endpoint});
        const logger = window.devSeq;
        bootstrap({collectUrl: '/unexpected'});
        const reusedLogger = window.devSeq === logger;
        logger.debug();
        logger.info(42);
        logger.warn('warning.event', {quoteId: 123});
        logger.error('error.event', {retry: false});

        return {
            initializedWithoutEndpoint,
            reusedLogger,
            beacons: await Promise.all(beacons.map(async ({url, body}) => ({
                url, type: body.type, payload: JSON.parse(await body.text())
            })))
        };
    }, {bootstrap, endpoint});

    expect(result.initializedWithoutEndpoint).toBe(false);
    expect(result.reusedLogger).toBe(true);
    expect(result.beacons).toEqual([
        ['Debug', 'frontend.bootstrap.loaded', {pathname: '/', search: '?seq-component=1'}],
        ['Debug', 'frontend.event', {}],
        ['Info', '42', {}],
        ['Warning', 'warning.event', {quoteId: 123}],
        ['Error', 'error.event', {retry: false}]
    ].map(([level, message, context]) => ({
        url: endpoint,
        type: 'application/json',
        payload: {level, message, contextJson: JSON.stringify(context)}
    })));
});

test('the RequireJS component uses same-origin keepalive when the browser throws from sendBeacon', async ({page}) => {
    const bootstrap = await loadBootstrap(page);
    const requests = await page.evaluate(({bootstrap, endpoint}) => {
        const requests = [];
        navigator.sendBeacon = () => { throw new Error('Beacon unavailable'); };
        window.fetch = (url, options) => {
            const {body, ...request} = options;
            requests.push({url, ...request, payload: JSON.parse(body)});
            return Promise.resolve();
        };
        delete window.devSeq;
        bootstrap({collectUrl: endpoint});
        window.devSeq.info('fallback.event', {ready: true});

        // Logging should also return normally when neither transport can be used.
        window.fetch = undefined;
        window.devSeq.info('unavailable.event');
        window.fetch = () => { throw new Error('Fetch unavailable'); };
        window.devSeq.error('unavailable.event');
        return requests;
    }, {bootstrap, endpoint});

    expect(requests).toEqual([
        ['Debug', 'frontend.bootstrap.loaded', {pathname: '/', search: '?seq-component=1'}],
        ['Info', 'fallback.event', {ready: true}]
    ].map(([level, message, context]) => ({
        url: endpoint,
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        keepalive: true,
        credentials: 'same-origin',
        payload: {level, message, contextJson: JSON.stringify(context)}
    })));
});
