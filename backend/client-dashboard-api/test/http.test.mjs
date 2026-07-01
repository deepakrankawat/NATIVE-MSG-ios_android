import assert from 'node:assert/strict';
import {createServer, request as httpRequest} from 'node:http';
import {afterEach, describe, it} from 'node:test';

import {createRequestHandler} from '../src/http.mjs';

const servers = [];

afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
});

const startServer = async ({getDashboard, requireHttps = false}) => {
    const config = {maxConcurrentRequests: 10, requireHttps};
    const server = createServer(createRequestHandler({config, getDashboard}));
    servers.push(server);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    return `http://127.0.0.1:${address.port}`;
};

describe('client dashboard HTTP endpoint', () => {
    it('reads only the token header and ignores client-supplied identity parameters', async () => {
        let receivedArguments;
        const getDashboard = async (...args) => {
            receivedArguments = args;
            return {user: {email: 'client-a@example.com'}, jobs: [], operations: [], projects: [], tasks: []};
        };
        const baseUrl = await startServer({getDashboard});

        const response = await fetch(`${baseUrl}/api/client-dashboard?email=client-b@example.com&mattermost_user_id=user-b`, {
            headers: {'X-Mattermost-Token': 'client-a-token'},
        });

        assert.equal(response.status, 200);
        assert.equal(receivedArguments[0], 'client-a-token');
        assert.ok(receivedArguments[1] instanceof AbortSignal);
        assert.equal(receivedArguments.length, 2);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.deepEqual(await response.json(), {
            user: {email: 'client-a@example.com'},
            jobs: [],
            operations: [],
            projects: [],
            tasks: [],
        });
    });

    it('rejects non-GET methods', async () => {
        const baseUrl = await startServer({getDashboard: async () => ({})});
        const response = await fetch(`${baseUrl}/api/client-dashboard`, {method: 'POST'});
        assert.equal(response.status, 405);
    });

    it('rejects a malformed request target without invoking the dashboard service', async () => {
        let dashboardCalled = false;
        const baseUrl = await startServer({getDashboard: async () => {
            dashboardCalled = true;
            return {};
        }});
        const target = new URL(baseUrl);

        const status = await new Promise((resolve, reject) => {
            const request = httpRequest({
                hostname: target.hostname,
                path: '//[',
                port: target.port,
            }, (response) => {
                response.resume();
                response.on('end', () => resolve(response.statusCode));
            });
            request.on('error', reject);
            request.end();
        });

        assert.equal(status, 400);
        assert.equal(dashboardCalled, false);
    });

    it('requires HTTPS when configured for production', async () => {
        const baseUrl = await startServer({getDashboard: async () => ({}), requireHttps: true});
        const response = await fetch(`${baseUrl}/api/client-dashboard`);
        assert.equal(response.status, 400);
    });
});
