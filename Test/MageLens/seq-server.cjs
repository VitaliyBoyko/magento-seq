// SPDX-FileCopyrightText: Private Entrepreneur Vitalii Boiko
// SPDX-License-Identifier: MIT

const http = require('node:http');

const events = [];
http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (request.method === 'GET' && url.pathname === '/api') {
        response.writeHead(200).end();
    } else if (request.method === 'GET' && url.pathname === '/events') {
        const matches = events.filter(({event}) => event['@mt'] === url.searchParams.get('message'));
        response.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify(matches));
    } else if (request.method === 'POST' && request.url === '/api/events/raw?clef') {
        request.setEncoding('utf8');
        let payload = '';
        for await (const chunk of request) {
            payload += chunk;
        }
        try {
            const event = JSON.parse(payload);
            events.push({
                event,
                apiKey: request.headers['x-seq-apikey'],
                contentType: request.headers['content-type'],
                newlineTerminated: payload.endsWith('\n')
            });
            response.writeHead(201).end();
        } catch {
            response.writeHead(400).end();
        }
    } else {
        response.writeHead(404).end();
    }
}).listen(5341, '0.0.0.0');
