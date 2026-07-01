// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {advanceTimers} from '@test/timer_helpers';

import {
    DashboardErrorCode,
    DashboardRequestError,
    fetchClientDashboard,
    type DashboardResponse,
} from './erpnextDashboard';

jest.mock('@assets/config.json', () => ({
    ClientDashboardApiUrl: 'https://dashboard-api.test/',
}));

const dashboard: DashboardResponse = {
    user: {
        mattermost_user_id: 'mattermost-user-id',
        username: 'client-user',
        email: 'client@example.com',
        full_name: 'Client User',
    },
    jobs: [],
    operations: [],
    projects: [],
    tasks: [],
};

describe('fetchClientDashboard', () => {
    beforeEach(() => {
        global.fetch = jest.fn();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('should send only the Mattermost session token to the configured secure endpoint', async () => {
        jest.mocked(fetch).mockResolvedValue({
            ok: true,
            status: 200,
            json: jest.fn().mockResolvedValue(dashboard),
        } as unknown as Response);

        const result = await fetchClientDashboard('session-token');

        expect(result).toEqual(dashboard);
        expect(fetch).toHaveBeenCalledWith('https://dashboard-api.test/api/client-dashboard', {
            method: 'GET',
            headers: {
                Accept: 'application/json',
                'X-Mattermost-Token': 'session-token',
            },
            signal: expect.any(AbortSignal),
        });
    });

    it('should reject a missing Mattermost session before making a request', async () => {
        await expect(fetchClientDashboard('')).rejects.toMatchObject({
            code: DashboardErrorCode.InvalidSession,
            status: 401,
        });
        expect(fetch).not.toHaveBeenCalled();
    });

    it.each([
        [401, DashboardErrorCode.InvalidSession],
        [403, DashboardErrorCode.NotLinked],
        [502, DashboardErrorCode.Unavailable],
    ])('should map HTTP %s to a safe dashboard error', async (status, code) => {
        jest.mocked(fetch).mockResolvedValue({
            ok: false,
            status,
        } as Response);

        await expect(fetchClientDashboard('session-token')).rejects.toEqual(
            new DashboardRequestError(code, status),
        );
    });

    it('should map network failures to a safe unavailable error', async () => {
        jest.mocked(fetch).mockRejectedValue(new Error('private network details'));

        await expect(fetchClientDashboard('session-token')).rejects.toEqual(
            new DashboardRequestError(DashboardErrorCode.Unavailable),
        );
    });

    it('should abort a request that exceeds the dashboard timeout', async () => {
        jest.useFakeTimers({doNotFake: ['nextTick']});
        jest.mocked(fetch).mockImplementation((_input, options) => new Promise((_resolve, reject) => {
            options?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }));

        const request = fetchClientDashboard('session-token');
        await advanceTimers(15000);

        await expect(request).rejects.toEqual(new DashboardRequestError(DashboardErrorCode.Timeout));
    });

    it('should validate operations and tasks with optional and nullable ERPNext fields', async () => {
        const responseDashboard: DashboardResponse = {
            ...dashboard,
            jobs: [{name: 'LPO-JOB-0001', job_title: null}],
            operations: [{
                name: 'LPO-OP-0001',
                operation_title: 'Review evidence',
                assigned_to: null,
            }],
            projects: [{name: 'PROJ-0001', percent_complete: null}],
            tasks: [{
                name: 'TASK-0001',
                subject: 'Prepare chronology',
                project: 'PROJ-0001',
                progress: 25,
            }],
        };
        jest.mocked(fetch).mockResolvedValue({
            ok: true,
            status: 200,
            json: jest.fn().mockResolvedValue(responseDashboard),
        } as unknown as Response);

        await expect(fetchClientDashboard('session-token')).resolves.toEqual(responseDashboard);
    });

    it.each([
        [{...dashboard, operations: [{name: 'LPO-OP-0001', due_date: 123}]}],
        [{...dashboard, tasks: [{name: 'TASK-0001', project: 'PROJ-0001', progress: 'complete'}]}],
    ])('should reject malformed operation or task fields as unavailable', async (responseDashboard) => {
        jest.mocked(fetch).mockResolvedValue({
            ok: true,
            status: 200,
            json: jest.fn().mockResolvedValue(responseDashboard),
        } as unknown as Response);

        await expect(fetchClientDashboard('session-token')).rejects.toEqual(
            new DashboardRequestError(DashboardErrorCode.Unavailable),
        );
    });

    it('should reject a task outside the returned authorized projects', async () => {
        const responseDashboard = {
            ...dashboard,
            projects: [{name: 'PROJ-0001'}],
            tasks: [{name: 'TASK-B', project: 'PROJ-B'}],
        };
        jest.mocked(fetch).mockResolvedValue({
            ok: true,
            status: 200,
            json: jest.fn().mockResolvedValue(responseDashboard),
        } as unknown as Response);

        await expect(fetchClientDashboard('session-token')).rejects.toEqual(
            new DashboardRequestError(DashboardErrorCode.Unavailable),
        );
    });

    it('should abort from an external signal and remove its listener', async () => {
        const externalController = new AbortController();
        const removeEventListener = jest.spyOn(externalController.signal, 'removeEventListener');
        jest.mocked(fetch).mockImplementation((_input, options) => new Promise((_resolve, reject) => {
            options?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }));

        const request = fetchClientDashboard('session-token', externalController.signal);
        externalController.abort();

        await expect(request).rejects.toEqual(new DashboardRequestError(DashboardErrorCode.Cancelled));
        expect(removeEventListener).toHaveBeenCalledWith('abort', expect.any(Function));
    });

    it('should reject an already-aborted external signal without making a request', async () => {
        const externalController = new AbortController();
        externalController.abort();

        await expect(fetchClientDashboard('session-token', externalController.signal)).rejects.toEqual(
            new DashboardRequestError(DashboardErrorCode.Cancelled),
        );
        expect(fetch).not.toHaveBeenCalled();
    });

    it('should safely reject a non-JSON success response', async () => {
        jest.mocked(fetch).mockResolvedValue({
            ok: true,
            status: 200,
            json: jest.fn().mockRejectedValue(new SyntaxError('Unexpected token <')),
        } as unknown as Response);

        await expect(fetchClientDashboard('session-token')).rejects.toEqual(
            new DashboardRequestError(DashboardErrorCode.Unavailable),
        );
    });

    it('should reject malformed success payloads as unavailable', async () => {
        jest.mocked(fetch).mockResolvedValue({
            ok: true,
            status: 200,
            json: jest.fn().mockResolvedValue({user: dashboard.user}),
        } as unknown as Response);

        await expect(fetchClientDashboard('session-token')).rejects.toEqual(
            new DashboardRequestError(DashboardErrorCode.Unavailable),
        );
    });
});
