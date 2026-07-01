import {DashboardHttpError} from './dashboard.mjs';

const sendJson = (response, status, body) => {
    if (response.destroyed || response.writableEnded) {
        return;
    }
    response.writeHead(status, {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json; charset=utf-8',
        'Referrer-Policy': 'no-referrer',
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
        'X-Content-Type-Options': 'nosniff',
    });
    response.end(JSON.stringify(body));
};

const isHttpsRequest = (request, requireHttps) => {
    if (!requireHttps || request.socket.encrypted) {
        return true;
    }
    return request.headers['x-forwarded-proto'] === 'https';
};

export const createRequestHandler = ({config, getDashboard}) => {
    let activeRequests = 0;

    return async (request, response) => {
        let requestUrl;
        try {
            requestUrl = new URL(request.url ?? '/', 'http://localhost');
        } catch {
            sendJson(response, 400, {error: {code: 'invalid_request', message: 'Invalid request'}});
            return;
        }

        if (requestUrl.pathname !== '/api/client-dashboard') {
            sendJson(response, 404, {error: {code: 'not_found', message: 'Not found'}});
            return;
        }
        if (request.method !== 'GET') {
            sendJson(response, 405, {error: {code: 'method_not_allowed', message: 'Method not allowed'}});
            return;
        }
        if (!isHttpsRequest(request, config.requireHttps)) {
            sendJson(response, 400, {error: {code: 'https_required', message: 'HTTPS is required'}});
            return;
        }
        if (activeRequests >= config.maxConcurrentRequests) {
            sendJson(response, 503, {error: {code: 'server_busy', message: 'Dashboard service is busy'}});
            return;
        }

        activeRequests += 1;
        const disconnectController = new AbortController();
        response.on('close', () => {
            if (!response.writableEnded) {
                disconnectController.abort();
            }
        });

        try {
            const dashboard = await getDashboard(request.headers['x-mattermost-token'], disconnectController.signal);
            sendJson(response, 200, dashboard);
        } catch (error) {
            if (error instanceof DashboardHttpError) {
                sendJson(response, error.status, {error: {code: error.code, message: error.message}});
            } else {
                sendJson(response, 500, {error: {code: 'internal_error', message: 'Unable to load the dashboard'}});
            }
        } finally {
            activeRequests -= 1;
        }
    };
};
