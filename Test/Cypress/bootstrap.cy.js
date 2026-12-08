// SPDX-FileCopyrightText: Private Entrepreneur Vitalii Boiko
// SPDX-License-Identifier: MIT

const endpoint = '/rest/V1/vitaliiboiko-seq/collect';
const bootstrapContext = {pathname: '/', search: '?seq-component=1'};

function loadBootstrap() {
    cy.visit('/?seq-component=1');
    return cy.window().then(win => new Cypress.Promise((resolve, reject) => {
        win.require(['VitaliiBoiko_Seq/js/bootstrap'], bootstrap => resolve({win, bootstrap}), reject);
    }));
}

function payload(level, message, context) {
    return {level, message, contextJson: JSON.stringify(context)};
}

describe('RequireJS logging component', () => {
    it('initializes once and sends all four log levels as JSON beacons', () => {
        loadBootstrap().then(async ({win, bootstrap}) => {
            const beacons = [];
            win.navigator.sendBeacon = (url, body) => {
                beacons.push({url, body});
                return true;
            };
            delete win.devSeq;
            bootstrap({});
            expect(win.devSeq).to.equal(undefined);

            bootstrap({collectUrl: endpoint});
            const logger = win.devSeq;
            bootstrap({collectUrl: '/unexpected'});
            expect(win.devSeq).to.equal(logger);
            logger.debug();
            logger.info(42);
            logger.warn('warning.event', {quoteId: 123});
            logger.error('error.event', {retry: false});

            const sent = await Promise.all(beacons.map(async ({url, body}) => ({
                url, type: body.type, payload: JSON.parse(await body.text())
            })));
            expect(sent).to.deep.equal([
                payload('Debug', 'frontend.bootstrap.loaded', bootstrapContext),
                payload('Debug', 'frontend.event', {}),
                payload('Info', '42', {}),
                payload('Warning', 'warning.event', {quoteId: 123}),
                payload('Error', 'error.event', {retry: false})
            ].map(event => ({url: endpoint, type: 'application/json', payload: event})));
        });
    });

    it('uses same-origin keepalive when the browser throws from sendBeacon', () => {
        loadBootstrap().then(({win, bootstrap}) => {
            const requests = [];
            win.navigator.sendBeacon = () => { throw new Error('Beacon unavailable'); };
            win.fetch = (url, options) => {
                const {body, ...request} = options;
                requests.push({url, ...request, payload: JSON.parse(body)});
                return win.Promise.resolve();
            };
            delete win.devSeq;
            bootstrap({collectUrl: endpoint});
            win.devSeq.info('fallback.event', {ready: true});

            // Logging should return normally when neither transport can be used.
            win.fetch = undefined;
            win.devSeq.info('unavailable.event');
            win.fetch = () => { throw new Error('Fetch unavailable'); };
            win.devSeq.error('unavailable.event');

            expect(requests).to.deep.equal([
                payload('Debug', 'frontend.bootstrap.loaded', bootstrapContext),
                payload('Info', 'fallback.event', {ready: true})
            ].map(event => ({
                url: endpoint,
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                keepalive: true,
                credentials: 'same-origin',
                payload: event
            })));
        });
    });
});
