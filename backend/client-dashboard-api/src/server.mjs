import {createServer} from 'node:http';

import {loadConfig} from './config.mjs';
import {createDashboardService} from './dashboard.mjs';
import {createRequestHandler} from './http.mjs';

const config = loadConfig();
const getDashboard = createDashboardService({config});
const server = createServer(createRequestHandler({config, getDashboard}));

server.requestTimeout = config.requestTimeoutMs + 3000;
server.headersTimeout = config.requestTimeoutMs + 4000;
server.listen(config.port, '127.0.0.1');
