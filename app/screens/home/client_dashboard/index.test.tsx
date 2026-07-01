// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';
import {RefreshControl} from 'react-native';

import {switchToChannelById} from '@actions/remote/channel';
import {getServerCredentials} from '@init/credentials';
import {
    DashboardErrorCode,
    DashboardRequestError,
    fetchClientDashboard,
    type DashboardResponse,
} from '@services/erpnextDashboard';
import {act, fireEvent, renderWithIntlAndTheme, waitFor} from '@test/intl-test-helper';

import ClientDashboard from './index';

const serverUrl = 'https://msg.lexocrates.com';
const sessionToken = 'sensitive-session-token';

const dashboard: DashboardResponse = {
    user: {
        mattermost_user_id: 'user-a',
        username: 'clienta',
        email: 'client-a@example.com',
        full_name: 'Client A',
    },
    jobs: [{
        name: 'LPO-JOB-0001',
        job_title: 'Contract Review',
        client: 'ABC Law Firm',
        status: 'In Progress',
        workflow_state: 'Under Review',
        due_date: '2026-07-15',
        matter_type: 'Contract Review',
        mattermost_channel_id: 'job-channel-id',
        modified: '2026-06-20 12:00:00',
    }],
    operations: [{
        name: 'LPO-OP-0001',
        operation_title: 'Review termination clause',
        lpo_job: 'LPO-JOB-0001',
        status: 'Open',
        assigned_to: 'lawyer@example.com',
        due_date: '2026-07-12',
        mattermost_channel_id: 'operation-channel-id',
    }],
    projects: [{
        name: 'PROJ-0001',
        project_name: 'ABC Contract Review Project',
        status: 'Open',
        expected_start_date: '2026-07-01',
        expected_end_date: '2026-07-30',
        percent_complete: 45,
        modified: '2026-06-20 12:00:00',
    }],
    tasks: [{
        name: 'TASK-0001',
        subject: 'Prepare advice note',
        project: 'PROJ-0001',
        status: 'Working',
        priority: 'High',
        exp_end_date: '2026-07-20',
        progress: 35,
        mattermost_channel_id: 'task-channel-id',
    }],
};

jest.mock('@context/server', () => ({
    useServerUrl: jest.fn(() => serverUrl),
}));
jest.mock('expo-router', () => ({
    useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
}));
jest.mock('@init/credentials', () => ({
    getServerCredentials: jest.fn(),
}));
jest.mock('@services/erpnextDashboard', () => ({
    ...jest.requireActual('@services/erpnextDashboard'),
    fetchClientDashboard: jest.fn(),
}));
jest.mock('@actions/remote/channel', () => ({
    switchToChannelById: jest.fn(),
}));
jest.mock('@components/navigation_header', () => ({
    __esModule: true,
    default: () => null,
}));

describe('ClientDashboard', () => {
    beforeEach(() => {
        jest.mocked(getServerCredentials).mockResolvedValue({serverUrl, token: sessionToken, userId: 'user-a'});
        jest.mocked(fetchClientDashboard).mockResolvedValue(dashboard);
    });

    it('should load using the active Mattermost Keychain token and render all returned dashboard sections', async () => {
        const {getByTestId, getByText, queryByText} = renderWithIntlAndTheme(<ClientDashboard/>);

        expect(getByTestId('client_dashboard.loading')).toBeTruthy();
        await waitFor(() => expect(getByTestId('client_dashboard.scroll_view')).toBeTruthy());

        expect(getServerCredentials).toHaveBeenCalledWith(serverUrl);
        expect(fetchClientDashboard).toHaveBeenCalledWith(sessionToken, expect.any(AbortSignal));
        expect(getByText('Contract Review')).toBeTruthy();
        expect(getByText('Workflow: Under Review')).toBeTruthy();
        expect(getByText('Review termination clause')).toBeTruthy();
        expect(getByText('ABC Contract Review Project')).toBeTruthy();
        expect(getByText('45% complete')).toBeTruthy();
        expect(getByText('Prepare advice note')).toBeTruthy();
        expect(getByText('35% complete')).toBeTruthy();
        expect(queryByText(sessionToken)).toBeNull();
    });

    it('should render independent empty states for every dashboard section', async () => {
        jest.mocked(fetchClientDashboard).mockResolvedValue({...dashboard, jobs: [], operations: [], projects: [], tasks: []});

        const {getByTestId} = renderWithIntlAndTheme(<ClientDashboard/>);

        await waitFor(() => expect(getByTestId('client_dashboard.jobs.empty')).toBeTruthy());
        expect(getByTestId('client_dashboard.operations.empty')).toBeTruthy();
        expect(getByTestId('client_dashboard.projects.empty')).toBeTruthy();
        expect(getByTestId('client_dashboard.tasks.empty')).toBeTruthy();
    });

    it('should open a linked channel using the existing Mattermost channel action', async () => {
        const {getByTestId} = renderWithIntlAndTheme(<ClientDashboard/>);
        await waitFor(() => expect(getByTestId('client_dashboard.job.LPO-JOB-0001.channel.button')).toBeTruthy());

        fireEvent.press(getByTestId('client_dashboard.job.LPO-JOB-0001.channel.button'));

        expect(switchToChannelById).toHaveBeenCalledWith(serverUrl, 'job-channel-id');
        expect(() => getByTestId('client_dashboard.project.PROJ-0001.channel.button')).toThrow();

        fireEvent.press(getByTestId('client_dashboard.operation.LPO-OP-0001.channel.button'));
        expect(switchToChannelById).toHaveBeenCalledWith(serverUrl, 'operation-channel-id');

        fireEvent.press(getByTestId('client_dashboard.task.TASK-0001.channel.button'));
        expect(switchToChannelById).toHaveBeenCalledWith(serverUrl, 'task-channel-id');
    });

    it('should show a safe error and retry without rendering the token', async () => {
        jest.mocked(fetchClientDashboard).
            mockRejectedValueOnce(new DashboardRequestError(DashboardErrorCode.Unavailable)).
            mockResolvedValueOnce(dashboard);

        const {getByTestId, getByText, queryByText} = renderWithIntlAndTheme(<ClientDashboard/>);

        await waitFor(() => expect(getByTestId('client_dashboard.error')).toBeTruthy());
        expect(getByText('We could not load your dashboard. Please try again.')).toBeTruthy();
        expect(queryByText(sessionToken)).toBeNull();

        fireEvent.press(getByText('Retry'));
        await waitFor(() => expect(getByTestId('client_dashboard.scroll_view')).toBeTruthy());
        expect(fetchClientDashboard).toHaveBeenCalledTimes(2);
    });

    it('should show a session error without requesting the dashboard when Keychain credentials are missing', async () => {
        jest.mocked(getServerCredentials).mockResolvedValue(null);
        const screen = renderWithIntlAndTheme(<ClientDashboard/>);

        await waitFor(() => expect(screen.getByTestId('client_dashboard.error')).toBeTruthy());
        expect(screen.getByText('Your Mattermost session has expired. Please sign in again.')).toBeTruthy();
        expect(fetchClientDashboard).not.toHaveBeenCalled();
    });

    it('should refresh the dashboard with a newly read Keychain token', async () => {
        const screen = renderWithIntlAndTheme(<ClientDashboard/>);
        await waitFor(() => expect(screen.getByTestId('client_dashboard.scroll_view')).toBeTruthy());
        jest.mocked(getServerCredentials).mockResolvedValue({serverUrl, token: 'refreshed-session-token', userId: 'user-a'});
        const getByType = screen.UNSAFE_getByType;

        fireEvent(getByType(RefreshControl), 'refresh');

        await waitFor(() => expect(fetchClientDashboard).toHaveBeenCalledWith('refreshed-session-token', expect.any(AbortSignal)));
        expect(getServerCredentials).toHaveBeenCalledTimes(2);
    });

    it('should retain data and show a safe retry banner when a refresh is temporarily unavailable', async () => {
        jest.mocked(fetchClientDashboard).
            mockResolvedValueOnce(dashboard).
            mockRejectedValueOnce(new DashboardRequestError(DashboardErrorCode.Unavailable));
        const screen = renderWithIntlAndTheme(<ClientDashboard/>);
        await waitFor(() => expect(screen.getByTestId('client_dashboard.scroll_view')).toBeTruthy());
        const getByType = screen.UNSAFE_getByType;

        fireEvent(getByType(RefreshControl), 'refresh');

        await waitFor(() => expect(screen.getByTestId('client_dashboard.refresh_error')).toBeTruthy());
        expect(screen.getByTestId('client_dashboard.job.LPO-JOB-0001')).toBeTruthy();
    });

    it('should clear previously loaded data when refresh detects an invalid session', async () => {
        jest.mocked(fetchClientDashboard).
            mockResolvedValueOnce(dashboard).
            mockRejectedValueOnce(new DashboardRequestError(DashboardErrorCode.InvalidSession, 401));
        const screen = renderWithIntlAndTheme(<ClientDashboard/>);
        await waitFor(() => expect(screen.getByTestId('client_dashboard.scroll_view')).toBeTruthy());
        const getByType = screen.UNSAFE_getByType;

        fireEvent(getByType(RefreshControl), 'refresh');

        await waitFor(() => expect(screen.getByTestId('client_dashboard.error')).toBeTruthy());
        expect(screen.queryByTestId('client_dashboard.job.LPO-JOB-0001')).toBeNull();
    });

    it('should cancel an in-flight request when the screen unmounts', async () => {
        let requestSignal: AbortSignal | undefined;
        jest.mocked(fetchClientDashboard).mockImplementation((_token, signal) => {
            requestSignal = signal;
            return new Promise((_resolve, reject) => {
                signal?.addEventListener('abort', () => reject(new DashboardRequestError(DashboardErrorCode.Cancelled)));
            });
        });
        const screen = renderWithIntlAndTheme(<ClientDashboard/>);

        await waitFor(() => expect(fetchClientDashboard).toHaveBeenCalledTimes(1));
        screen.unmount();

        expect(requestSignal?.aborted).toBe(true);
    });

    it('should abort an overlapping refresh and ignore its late response', async () => {
        let staleSignal: AbortSignal | undefined;
        let resolveStale: ((value: DashboardResponse) => void) | undefined;
        const staleDashboard = {...dashboard, jobs: [{...dashboard.jobs[0], name: 'STALE-JOB', job_title: 'Stale work'}]};
        const currentDashboard = {...dashboard, jobs: [{...dashboard.jobs[0], name: 'CURRENT-JOB', job_title: 'Current work'}]};
        jest.mocked(fetchClientDashboard).
            mockResolvedValueOnce(dashboard).
            mockImplementationOnce((_token, signal) => {
                staleSignal = signal;
                return new Promise((resolve) => {
                    resolveStale = resolve;
                });
            }).
            mockResolvedValueOnce(currentDashboard);
        const screen = renderWithIntlAndTheme(<ClientDashboard/>);
        await waitFor(() => expect(screen.getByTestId('client_dashboard.scroll_view')).toBeTruthy());
        const getByType = screen.UNSAFE_getByType;
        const refreshControl = getByType(RefreshControl);

        fireEvent(refreshControl, 'refresh');
        await waitFor(() => expect(fetchClientDashboard).toHaveBeenCalledTimes(2));
        fireEvent(refreshControl, 'refresh');

        await waitFor(() => expect(screen.getByText('Current work')).toBeTruthy());
        expect(staleSignal?.aborted).toBe(true);
        await act(async () => resolveStale?.(staleDashboard));
        expect(screen.queryByText('Stale work')).toBeNull();
        expect(screen.getByText('Current work')).toBeTruthy();
    });
});
