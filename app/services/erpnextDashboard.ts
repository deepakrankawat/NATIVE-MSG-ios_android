// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import LocalConfig from '@assets/config.json';

const REQUEST_TIMEOUT_MS = 15000;
const DASHBOARD_PATH = '/api/client-dashboard';

export type DashboardUser = {
    mattermost_user_id: string;
    username: string;
    email: string;
    full_name: string;
};

export type LpoJob = {
    name: string;
    job_title?: string | null;
    client?: string | null;
    client_user?: string | null;
    status?: string | null;
    workflow_state?: string | null;
    due_date?: string | null;
    matter_type?: string | null;
    mattermost_channel_id?: string | null;
    modified?: string | null;
};

export type LpoOperation = {
    name: string;
    operation_title?: string | null;
    lpo_job?: string | null;
    client?: string | null;
    client_user?: string | null;
    status?: string | null;
    workflow_state?: string | null;
    assigned_to?: string | null;
    start_date?: string | null;
    due_date?: string | null;
    mattermost_channel_id?: string | null;
    modified?: string | null;
};

export type ErpProject = {
    name: string;
    project_name?: string | null;
    client?: string | null;
    custom_client_user?: string | null;
    status?: string | null;
    expected_start_date?: string | null;
    expected_end_date?: string | null;
    percent_complete?: number | null;
    mattermost_channel_id?: string | null;
    modified?: string | null;
};

export type ErpTask = {
    name: string;
    subject?: string | null;
    project: string;
    status?: string | null;
    priority?: string | null;
    exp_start_date?: string | null;
    exp_end_date?: string | null;
    progress?: number | null;
    mattermost_channel_id?: string | null;
    modified?: string | null;
};

export type DashboardResponse = {
    user: DashboardUser;
    jobs: LpoJob[];
    operations: LpoOperation[];
    projects: ErpProject[];
    tasks: ErpTask[];
};

export const DashboardErrorCode = {
    Configuration: 'configuration',
    InvalidSession: 'invalid_session',
    NotLinked: 'not_linked',
    Cancelled: 'cancelled',
    Timeout: 'timeout',
    Unavailable: 'unavailable',
} as const;

export type DashboardErrorCodeValue = typeof DashboardErrorCode[keyof typeof DashboardErrorCode];

export class DashboardRequestError extends Error {
    code: DashboardErrorCodeValue;
    status?: number;

    constructor(code: DashboardErrorCodeValue, status?: number) {
        super(code);
        this.name = 'DashboardRequestError';
        this.code = code;
        this.status = status;
    }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isString = (value: unknown): value is string => typeof value === 'string';
const isOptionalNullableString = (value: unknown): value is string | null | undefined => value === undefined || value === null || isString(value);
const isOptionalNullableNumber = (value: unknown): value is number | null | undefined => value === undefined || value === null || typeof value === 'number';

const isDashboardUser = (value: unknown): value is DashboardUser => isRecord(value) &&
    isString(value.mattermost_user_id) &&
    isString(value.username) &&
    isString(value.email) &&
    isString(value.full_name);

const isLpoJob = (value: unknown): value is LpoJob => isRecord(value) &&
    isString(value.name) &&
    isOptionalNullableString(value.job_title) &&
    isOptionalNullableString(value.client) &&
    isOptionalNullableString(value.client_user) &&
    isOptionalNullableString(value.status) &&
    isOptionalNullableString(value.workflow_state) &&
    isOptionalNullableString(value.due_date) &&
    isOptionalNullableString(value.matter_type) &&
    isOptionalNullableString(value.mattermost_channel_id) &&
    isOptionalNullableString(value.modified);

const isLpoOperation = (value: unknown): value is LpoOperation => isRecord(value) &&
    isString(value.name) &&
    isOptionalNullableString(value.operation_title) &&
    isOptionalNullableString(value.lpo_job) &&
    isOptionalNullableString(value.client) &&
    isOptionalNullableString(value.client_user) &&
    isOptionalNullableString(value.status) &&
    isOptionalNullableString(value.workflow_state) &&
    isOptionalNullableString(value.assigned_to) &&
    isOptionalNullableString(value.start_date) &&
    isOptionalNullableString(value.due_date) &&
    isOptionalNullableString(value.mattermost_channel_id) &&
    isOptionalNullableString(value.modified);

const isErpProject = (value: unknown): value is ErpProject => isRecord(value) &&
    isString(value.name) &&
    isOptionalNullableString(value.project_name) &&
    isOptionalNullableString(value.client) &&
    isOptionalNullableString(value.custom_client_user) &&
    isOptionalNullableString(value.status) &&
    isOptionalNullableString(value.expected_start_date) &&
    isOptionalNullableString(value.expected_end_date) &&
    isOptionalNullableNumber(value.percent_complete) &&
    isOptionalNullableString(value.mattermost_channel_id) &&
    isOptionalNullableString(value.modified);

const isErpTask = (value: unknown): value is ErpTask => isRecord(value) &&
    isString(value.name) &&
    isOptionalNullableString(value.subject) &&
    isString(value.project) &&
    Boolean(value.project.trim()) &&
    isOptionalNullableString(value.status) &&
    isOptionalNullableString(value.priority) &&
    isOptionalNullableString(value.exp_start_date) &&
    isOptionalNullableString(value.exp_end_date) &&
    isOptionalNullableNumber(value.progress) &&
    isOptionalNullableString(value.mattermost_channel_id) &&
    isOptionalNullableString(value.modified);

const isDashboardResponse = (value: unknown): value is DashboardResponse => {
    if (!isRecord(value) ||
        !isDashboardUser(value.user) ||
        !Array.isArray(value.jobs) ||
        !value.jobs.every(isLpoJob) ||
        !Array.isArray(value.operations) ||
        !value.operations.every(isLpoOperation) ||
        !Array.isArray(value.projects) ||
        !value.projects.every(isErpProject) ||
        !Array.isArray(value.tasks) ||
        !value.tasks.every(isErpTask)) {
        return false;
    }

    const allowedProjects = new Set(value.projects.map((project) => project.name));
    return value.tasks.every((task) => allowedProjects.has(task.project));
};

const getDashboardUrl = () => {
    const baseUrl = LocalConfig.ClientDashboardApiUrl.trim().replace(/\/+$/, '');
    if (!baseUrl.startsWith('https://')) {
        throw new DashboardRequestError(DashboardErrorCode.Configuration);
    }
    return `${baseUrl}${DASHBOARD_PATH}`;
};

export async function fetchClientDashboard(mattermostSessionToken: string, externalSignal?: AbortSignal): Promise<DashboardResponse> {
    // Security boundary: the mobile client never accepts an email filter or ERPNext credentials.
    // The gateway must verify this Mattermost session and enforce record ownership server-side.
    if (!mattermostSessionToken) {
        throw new DashboardRequestError(DashboardErrorCode.InvalidSession, 401);
    }
    if (externalSignal?.aborted) {
        throw new DashboardRequestError(DashboardErrorCode.Cancelled);
    }

    const abortController = new AbortController();
    let didTimeout = false;
    const handleExternalAbort = () => abortController.abort();
    externalSignal?.addEventListener('abort', handleExternalAbort, {once: true});
    const timeout = setTimeout(() => {
        didTimeout = true;
        abortController.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(getDashboardUrl(), {
            method: 'GET',
            headers: {
                Accept: 'application/json',
                'X-Mattermost-Token': mattermostSessionToken,
            },
            signal: abortController.signal,
        });

        if (response.status === 401) {
            throw new DashboardRequestError(DashboardErrorCode.InvalidSession, response.status);
        }
        if (response.status === 403) {
            throw new DashboardRequestError(DashboardErrorCode.NotLinked, response.status);
        }
        if (!response.ok) {
            throw new DashboardRequestError(DashboardErrorCode.Unavailable, response.status);
        }

        const dashboard: unknown = await response.json();
        if (!isDashboardResponse(dashboard)) {
            throw new DashboardRequestError(DashboardErrorCode.Unavailable);
        }
        return dashboard;
    } catch (error) {
        if (error instanceof DashboardRequestError) {
            throw error;
        }
        if (didTimeout) {
            throw new DashboardRequestError(DashboardErrorCode.Timeout);
        }
        if (externalSignal?.aborted) {
            throw new DashboardRequestError(DashboardErrorCode.Cancelled);
        }
        throw new DashboardRequestError(DashboardErrorCode.Unavailable);
    } finally {
        clearTimeout(timeout);
        externalSignal?.removeEventListener('abort', handleExternalAbort);
    }
}
