import assert from 'node:assert/strict';
import {describe, it} from 'node:test';

import {createDashboardService, DashboardHttpError, getCurrentMattermostUser} from '../src/dashboard.mjs';

const config = {
    mattermostBaseUrl: 'https://msg.lexocrates.com',
    erpnextBaseUrl: 'https://portal.lexocrates.com',
    erpnextApiKey: 'test-key',
    erpnextApiSecret: 'test-secret',
    upstreamTimeoutMs: 100,
    requestTimeoutMs: 200,
    erpnextPageSize: 100,
    erpnextMaxRecords: 5000,
    erpnextTaskProjectChunkSize: 50,
    lpoOperationUserField: 'client_user',
    lpoOperationTitleField: 'operation_title',
};

const jsonResponse = (status, body) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
});

const getRequest = (calls, suffix) => calls.find(({url}) => url.pathname.endsWith(suffix));

const createSuccessfulFetch = ({email = ' Client@ABC Law.com ', jobs = [], projects = [], tasks = [], userExists = true} = {}) => {
    const calls = [];
    const fetchImpl = async (input, options) => {
        const url = new URL(input);
        calls.push({url, options});
        if (url.pathname === '/api/v4/users/me') {
            return jsonResponse(200, {id: 'mm-user-a', username: 'clienta', email});
        }
        if (url.pathname.endsWith('/User')) {
            return jsonResponse(200, {data: userExists ? [{name: email.trim().toLowerCase(), enabled: 1, full_name: 'Client A'}] : []});
        }
        if (url.pathname.endsWith('/LPO%20Job')) {
            return jsonResponse(200, {data: jobs});
        }
        if (url.pathname.endsWith('/Project')) {
            return jsonResponse(200, {data: projects});
        }
        if (url.pathname.endsWith('/Task')) {
            const filters = JSON.parse(url.searchParams.get('filters'));
            const allowedProjects = new Set(filters.find(([field]) => field === 'project')[2]);
            return jsonResponse(200, {data: tasks.filter((task) => allowedProjects.has(task.project))});
        }
        throw new Error(`Unexpected URL ${url}`);
    };
    return {calls, fetchImpl};
};

const expectDashboardError = async (promise, status, code) => {
    await assert.rejects(promise, (error) => {
        assert.ok(error instanceof DashboardHttpError);
        assert.equal(error.status, status);
        assert.equal(error.code, code);
        return true;
    });
};

describe('client dashboard service', () => {
    it('gets the current verified Mattermost user with a normalized email', async () => {
        let authorization;
        const fetchImpl = async (_input, options) => {
            authorization = options.headers.Authorization;
            return jsonResponse(200, {
                id: 'mm-user-a',
                username: 'clienta',
                email: ' Client-A@Example.com ',
            });
        };

        const user = await getCurrentMattermostUser({config, fetchImpl, token: ' mattermost-token '});

        assert.deepEqual(user, {
            mattermost_user_id: 'mm-user-a',
            username: 'clienta',
            email: 'client-a@example.com',
        });
        assert.equal(authorization, 'Bearer mattermost-token');
    });

    it('returns only records filtered by the verified normalized Mattermost email', async () => {
        const jobs = [{name: 'JOB-A', operation_title: 'Client operation', client_user: 'client@abc law.com', secret: 'must-not-reach-mobile'}];
        const projects = [{name: 'PROJECT-A'}];
        const tasks = [{name: 'TASK-A', project: 'PROJECT-A', secret: 'must-not-reach-mobile'}];
        const {calls, fetchImpl} = createSuccessfulFetch({jobs, projects, tasks});

        const result = await createDashboardService({config, fetchImpl})('mm-session-token');

        assert.deepEqual(result, {
            user: {
                mattermost_user_id: 'mm-user-a',
                username: 'clienta',
                email: 'client@abc law.com',
                full_name: 'Client A',
            },
            jobs: [{name: 'JOB-A', client_user: 'client@abc law.com'}],
            operations: [{name: 'JOB-A', operation_title: 'Client operation', lpo_job: 'JOB-A', client_user: 'client@abc law.com'}],
            projects,
            tasks: [{name: 'TASK-A', project: 'PROJECT-A'}],
        });
        const mattermostRequest = getRequest(calls, '/api/v4/users/me');
        assert.equal(mattermostRequest.options.headers.Authorization, 'Bearer mm-session-token');

        const userRequest = getRequest(calls, '/User');
        assert.deepEqual(JSON.parse(userRequest.url.searchParams.get('filters')), [
            ['name', '=', 'client@abc law.com'],
            ['enabled', '=', 1],
        ]);
        const jobRequest = getRequest(calls, '/LPO%20Job');
        assert.deepEqual(JSON.parse(jobRequest.url.searchParams.get('filters')), [['client_user', '=', 'client@abc law.com']]);
        assert.equal(getRequest(calls, '/LPO%20Engagement'), undefined);
        assert.ok(JSON.parse(jobRequest.url.searchParams.get('fields')).includes('operation_title'));
        const projectRequest = getRequest(calls, '/Project');
        assert.deepEqual(JSON.parse(projectRequest.url.searchParams.get('filters')), [['custom_client_user', '=', 'client@abc law.com']]);
        const taskRequest = getRequest(calls, '/Task');
        assert.deepEqual(JSON.parse(taskRequest.url.searchParams.get('filters')), [['project', 'in', ['PROJECT-A']]]);
        assert.equal(jobRequest.options.headers.Authorization, 'token test-key:test-secret');
        assert.equal(jobRequest.options.headers['Content-Type'], 'application/json');
        assert.equal('secret' in result.jobs[0], false);
        assert.equal('secret' in result.operations[0], false);
        assert.equal('secret' in result.tasks[0], false);
    });

    it('returns 403 when the verified user has no enabled ERPNext account', async () => {
        const {fetchImpl} = createSuccessfulFetch({userExists: false});
        await expectDashboardError(createDashboardService({config, fetchImpl})('valid-token'), 403, 'erpnext_user_not_found');
    });

    it('returns 401 for an invalid Mattermost token', async () => {
        const fetchImpl = async () => jsonResponse(401, {});
        await expectDashboardError(createDashboardService({config, fetchImpl})('invalid-token'), 401, 'invalid_mattermost_token');
    });

    it('returns 401 for an expired Mattermost token', async () => {
        const fetchImpl = async () => jsonResponse(403, {});
        await expectDashboardError(createDashboardService({config, fetchImpl})('expired-token'), 401, 'invalid_mattermost_token');
    });

    it('isolates jobs, operations, projects, and tasks for two verified users', async () => {
        const identities = {
            'client-a-token': {id: 'user-a', username: 'clienta', email: 'client-a@example.com'},
            'client-b-token': {id: 'user-b', username: 'clientb', email: 'client-b@example.com'},
        };
        const fetchImpl = async (input, options) => {
            const url = new URL(input);
            if (url.pathname === '/api/v4/users/me') {
                const token = options.headers.Authorization.replace('Bearer ', '');
                return jsonResponse(200, identities[token]);
            }
            const filters = JSON.parse(url.searchParams.get('filters'));
            if (url.pathname.endsWith('/User')) {
                const email = filters[0][2];
                return jsonResponse(200, {data: [{name: email, enabled: 1, full_name: email}]});
            }
            if (url.pathname.endsWith('/LPO%20Job')) {
                const isClientA = filters[0][2].startsWith('client-a');
                return jsonResponse(200, {data: [{name: isClientA ? 'A-JOB' : 'B-JOB', operation_title: isClientA ? 'A-OPERATION' : 'B-OPERATION'}]});
            }
            if (url.pathname.endsWith('/Project')) {
                return jsonResponse(200, {data: [{name: filters[0][2].startsWith('client-a') ? 'A-PROJECT' : 'B-PROJECT'}]});
            }
            if (url.pathname.endsWith('/Task')) {
                const project = filters[0][2][0];
                return jsonResponse(200, {data: [{name: project.startsWith('A-') ? 'A-TASK' : 'B-TASK', project}]});
            }
            throw new Error(`Unexpected URL ${url}`);
        };

        const service = createDashboardService({config, fetchImpl});
        const clientA = await service('client-a-token');
        const clientB = await service('client-b-token');

        assert.deepEqual(clientA.jobs.map(({name}) => name), ['A-JOB']);
        assert.deepEqual(clientA.operations.map(({operation_title}) => operation_title), ['A-OPERATION']);
        assert.deepEqual(clientA.projects.map(({name}) => name), ['A-PROJECT']);
        assert.deepEqual(clientA.tasks.map(({name}) => name), ['A-TASK']);
        assert.deepEqual(clientB.jobs.map(({name}) => name), ['B-JOB']);
        assert.deepEqual(clientB.operations.map(({operation_title}) => operation_title), ['B-OPERATION']);
        assert.deepEqual(clientB.projects.map(({name}) => name), ['B-PROJECT']);
        assert.deepEqual(clientB.tasks.map(({name}) => name), ['B-TASK']);
    });

    it('uses configured LPO Job operation fields while preserving the stable response field', async () => {
        const schemaConfig = {
            ...config,
            lpoOperationUserField: 'custom_portal_user',
            lpoOperationTitleField: 'custom_operation_title',
        };
        const {calls, fetchImpl} = createSuccessfulFetch({
            jobs: [{name: 'JOB-A', custom_operation_title: 'Custom operation', custom_portal_user: 'client@abc law.com'}],
        });

        const result = await createDashboardService({config: schemaConfig, fetchImpl})('valid-token');

        assert.deepEqual(result.operations, [{name: 'JOB-A', operation_title: 'Custom operation', lpo_job: 'JOB-A', client_user: 'client@abc law.com'}]);
        const jobRequest = getRequest(calls, '/LPO%20Job');
        assert.deepEqual(JSON.parse(jobRequest.url.searchParams.get('filters')), [['client_user', '=', 'client@abc law.com']]);
        assert.ok(JSON.parse(jobRequest.url.searchParams.get('fields')).includes('custom_portal_user'));
        assert.ok(JSON.parse(jobRequest.url.searchParams.get('fields')).includes('custom_operation_title'));
    });

    it('requests a configured Task channel field and preserves the stable response field', async () => {
        const schemaConfig = {...config, erpnextTaskChannelField: 'custom_mm_channel'};
        const {calls, fetchImpl} = createSuccessfulFetch({
            projects: [{name: 'PROJECT-A'}],
            tasks: [{name: 'TASK-A', project: 'PROJECT-A', custom_mm_channel: 'channel-a'}],
        });

        const result = await createDashboardService({config: schemaConfig, fetchImpl})('valid-token');

        assert.deepEqual(result.tasks, [{name: 'TASK-A', project: 'PROJECT-A', mattermost_channel_id: 'channel-a'}]);
        const taskRequest = getRequest(calls, '/Task');
        assert.ok(JSON.parse(taskRequest.url.searchParams.get('fields')).includes('custom_mm_channel'));
    });

    it('returns empty arrays and skips the Task request when the user has no projects', async () => {
        const {calls, fetchImpl} = createSuccessfulFetch();
        const result = await createDashboardService({config, fetchImpl})('valid-token');
        assert.deepEqual(result.jobs, []);
        assert.deepEqual(result.operations, []);
        assert.deepEqual(result.projects, []);
        assert.deepEqual(result.tasks, []);
        assert.equal(getRequest(calls, '/Task'), undefined);
    });

    it('omits nullable optional ERPNext values from the response', async () => {
        const {fetchImpl} = createSuccessfulFetch({
            jobs: [{name: 'JOB-A', job_title: null, operation_title: null, assigned_to: null, due_date: null}],
            projects: [{name: 'PROJECT-A', percent_complete: null, expected_end_date: null}],
            tasks: [{name: 'TASK-A', project: 'PROJECT-A', priority: null, progress: null}],
        });

        const result = await createDashboardService({config, fetchImpl})('valid-token');

        assert.deepEqual(result.jobs, [{name: 'JOB-A'}]);
        assert.deepEqual(result.operations, [{name: 'JOB-A', lpo_job: 'JOB-A'}]);
        assert.deepEqual(result.projects, [{name: 'PROJECT-A'}]);
        assert.deepEqual(result.tasks, [{name: 'TASK-A', project: 'PROJECT-A'}]);
    });

    it('rejects a Task response outside the authorized Project scope', async () => {
        const {fetchImpl: successfulFetch} = createSuccessfulFetch({projects: [{name: 'PROJECT-A'}]});
        const fetchImpl = async (input, options) => {
            const url = new URL(input);
            if (url.pathname.endsWith('/Task')) {
                return jsonResponse(200, {data: [{name: 'TASK-B', project: 'PROJECT-B'}]});
            }
            return successfulFetch(input, options);
        };

        await expectDashboardError(createDashboardService({config, fetchImpl})('valid-token'), 502, 'invalid_upstream_response');
    });

    it('returns a safe 502 error when ERPNext is unavailable', async () => {
        const {fetchImpl: successfulFetch} = createSuccessfulFetch();
        const fetchImpl = async (input, options) => {
            if (new URL(input).pathname.startsWith('/api/resource/')) {
                throw new Error('connection details that must not escape');
            }
            return successfulFetch(input, options);
        };
        await expectDashboardError(createDashboardService({config, fetchImpl})('valid-token'), 502, 'upstream_unavailable');
    });

    it('returns exactly the configured record limit when there is no overflow', async () => {
        const cappedConfig = {...config, erpnextPageSize: 2, erpnextMaxRecords: 2};
        const jobs = [{name: 'JOB-1'}, {name: 'JOB-2'}];
        const {fetchImpl: successfulFetch} = createSuccessfulFetch();
        const fetchImpl = async (input, options) => {
            const url = new URL(input);
            if (url.pathname.endsWith('/LPO%20Job')) {
                return jsonResponse(200, {data: url.searchParams.get('limit_start') === '0' ? jobs : []});
            }
            return successfulFetch(input, options);
        };

        const result = await createDashboardService({config: cappedConfig, fetchImpl})('valid-token');
        assert.deepEqual(result.jobs, jobs);
    });

    it('paginates and derives operations from deduplicated LPO Jobs and project-scoped tasks', async () => {
        const pagedConfig = {...config, erpnextPageSize: 2, erpnextMaxRecords: 5};
        const {fetchImpl: successfulFetch} = createSuccessfulFetch({projects: [{name: 'PROJECT-A'}]});
        const fetchImpl = async (input, options) => {
            const url = new URL(input);
            const offset = Number.parseInt(url.searchParams.get('limit_start'), 10);
            if (url.pathname.endsWith('/LPO%20Job')) {
                const pages = new Map([
                    [0, [{name: 'JOB-1', operation_title: 'OPERATION-1'}, {name: 'JOB-1', operation_title: 'OPERATION-1'}]],
                    [2, [{name: 'JOB-2', operation_title: 'OPERATION-2'}]],
                ]);
                return jsonResponse(200, {data: pages.get(offset) ?? []});
            }
            if (url.pathname.endsWith('/Task')) {
                const pages = new Map([
                    [0, [{name: 'TASK-1', project: 'PROJECT-A'}, {name: 'TASK-1', project: 'PROJECT-A'}]],
                    [2, [{name: 'TASK-2', project: 'PROJECT-A'}]],
                ]);
                return jsonResponse(200, {data: pages.get(offset) ?? []});
            }
            return successfulFetch(input, options);
        };

        const result = await createDashboardService({config: pagedConfig, fetchImpl})('valid-token');

        assert.deepEqual(result.operations.map(({operation_title}) => operation_title), ['OPERATION-1', 'OPERATION-2']);
        assert.deepEqual(result.tasks.map(({name}) => name), ['TASK-1', 'TASK-2']);
    });

    it('enforces one global Task record cap across Project filter chunks', async () => {
        const cappedConfig = {...config, erpnextPageSize: 2, erpnextMaxRecords: 3, erpnextTaskProjectChunkSize: 1};
        const projects = [{name: 'PROJECT-1'}, {name: 'PROJECT-2'}, {name: 'PROJECT-3'}];
        const {fetchImpl: successfulFetch} = createSuccessfulFetch();
        const fetchImpl = async (input, options) => {
            const url = new URL(input);
            const offset = Number.parseInt(url.searchParams.get('limit_start'), 10);
            const limit = Number.parseInt(url.searchParams.get('limit_page_length'), 10);
            if (url.pathname.endsWith('/Project')) {
                return jsonResponse(200, {data: projects.slice(offset, offset + limit)});
            }
            if (url.pathname.endsWith('/Task')) {
                const project = JSON.parse(url.searchParams.get('filters'))[0][2][0];
                const tasks = project === 'PROJECT-1' ? [
                    {name: 'TASK-1', project},
                    {name: 'TASK-2', project},
                ] : [{name: `TASK-${project.at(-1)}-EXTRA`, project}];
                return jsonResponse(200, {data: tasks.slice(offset, offset + limit)});
            }
            return successfulFetch(input, options);
        };

        await expectDashboardError(createDashboardService({config: cappedConfig, fetchImpl})('valid-token'), 502, 'record_limit_exceeded');
    });

    it('applies one deadline to the complete dashboard operation', async () => {
        const deadlineConfig = {...config, requestTimeoutMs: 20, upstreamTimeoutMs: 1000};
        const fetchImpl = async (input, options) => {
            if (new URL(input).pathname === '/api/v4/users/me') {
                return jsonResponse(200, {id: 'user-a', username: 'clienta', email: 'client-a@example.com'});
            }
            return new Promise((_, reject) => {
                options.signal.addEventListener('abort', () => reject(new Error('aborted')));
            });
        };

        await expectDashboardError(createDashboardService({config: deadlineConfig, fetchImpl})('valid-token'), 502, 'upstream_unavailable');
    });
});
