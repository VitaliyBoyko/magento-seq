// SPDX-FileCopyrightText: Private Entrepreneur Vitalii Boiko
// SPDX-License-Identifier: MIT

const collectUrl = '/rest/V1/vitaliiboiko-seq/collect';
const captureUrl = 'http://localhost:5341/events';

function capturedEvents(message, deadline = Date.now() + 10000) {
    return cy.request({url: captureUrl, qs: {message}, log: false}).then(({body}) => {
        if (body.length || Date.now() >= deadline) {
            return body;
        }
        return cy.wait(100, {log: false}).then(() => capturedEvents(message, deadline));
    });
}

function expectEvent(message, expected) {
    return capturedEvents(message).then(events => {
        expect(events).to.have.length(1);
        const {event, ...request} = events[0];
        expect(request).to.deep.equal({
            apiKey: 'magelens-test-key',
            contentType: 'application/vnd.serilog.clef',
            newlineTerminated: true
        });
        expect(event).to.deep.include({'@mt': message, ...expected});
        expect(event['@t']).to.be.a('string');
        return event;
    });
}

describe('Seq forwarding', () => {
    it('forwards storefront instrumentation through the Magento REST route', () => {
        const message = `integration.browser.${crypto.randomUUID()}`;
        cy.visit('/');
        cy.document().its('documentElement.outerHTML').should('not.include', 'magelens-test-key');
        cy.window().its('devSeq.warn').should('be.a', 'function')
            .then(warn => warn(message, {quoteId: 123}));
        expectEvent(message, {
            '@l': 'Warning',
            context: {quoteId: 123},
            channel: 'frontend',
            source: 'frontend'
        }).then(event => expect(event.request).to.include({method: 'POST', area_code: 'webapi_rest'}));
    });

    it('preserves malformed context sent to the anonymous REST collector', () => {
        const raw = `{broken-${crypto.randomUUID()}`;
        cy.request('POST', collectUrl, {message: '   ', contextJson: raw, level: 'Debug'})
            .its('body').should('equal', true);
        expectEvent('frontend.event', {
            '@l': 'Debug',
            context: {raw_context: raw},
            channel: 'frontend',
            source: 'frontend'
        });
    });

    it('forwards the PHP instrumentation service and Magento Monolog records', () => {
        const id = crypto.randomUUID();
        cy.request(`/seqfixture/event/emit?id=${id}`).its('body').should('equal', true);
        expectEvent(`integration.backend.${id}`, {
            '@l': 'Info',
            channel: 'backend',
            source: 'instrumentation',
            context: {ordered_at: '2026-01-02T03:04:05+00:00', items: [1, 2]}
        });
        expectEvent(`integration.monolog.${id}`, {
            '@l': 'Warning',
            channel: 'monolog',
            source: 'monolog',
            context: {attempt: 1}
        }).then(event => expect(event.logger_channel).to.be.a('string'));
    });
});
