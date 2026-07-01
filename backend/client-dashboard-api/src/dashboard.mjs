const JOB_FIELDS = [
    'name',
    'job_title',
    'client',
    'client_user',
    'status',
    'workflow_state',
    'due_date',
    'matter_type',
    'mattermost_channel_id',
    'modified',
];

const JOB_OPERATION_FIELDS = [
    'operation_title',
    'client',
    'client_user',
    'status',
    'workflow_state',
    'assigned_to',
    'start_date',
    'due_date',
    'mattermost_channel_id',
    'modified',
];

const PROJECT_FIELDS = [
    'name',
    'project_name',
    'status',
    'expected_start_date',
    'expected_end_date',
    'percent_complete',
    'mattermost_channel_id',
    'modified',
];

const OPERATION_FIELDS = [
    'name',
    'operation_title',
    'lpo_job',
    'client',
    'client_user',
    'status',
    'workflow_state',
    'assigned_to',
    'start_date',
    'due_date',
    'mattermost_channel_id',
    'modified',
];

const TASK_FIELDS = [
    'name',
    'subject',
    'project',
    'status',
    'priority',
    'exp_start_date',
    'exp_end_date',
    'progress',
    'modified',
];

const NUMERIC_FIELDS = new Set(['enabled', 'percent_complete', 'progress']);

export class DashboardHttpError extends Error {
    constructor(status, code, message) {
        super(message);
        this.name = 'DashboardHttpError';
        this.status = status;
        this.code = code;
    }
}

const fetchJson = async ({fetchImpl, url, headers, requestSignal, timeoutMs, upstreamName}) => {
    try {
        const response = await fetchImpl(url, {
            method: 'GET',
            headers,
            redirect: 'error',
            signal: AbortSignal.any([requestSignal, AbortSignal.timeout(timeoutMs)]),
        });
        return response;
    } catch {
        throw new DashboardHttpError(502, 'upstream_unavailable', `${upstreamName} is unavailable`);
    }
};

const parseJson = async (response, upstreamName) => {
    try {
        return await response.json();
    } catch {
        throw new DashboardHttpError(502, 'invalid_upstream_response', `${upstreamName} returned an invalid response`);
    }
};

export const getCurrentMattermostUser = async ({config, fetchImpl = fetch, requestSignal, token}) => {
    const normalizedToken = typeof token === 'string' ? token.trim() : '';
    if (!normalizedToken || normalizedToken.length > 4096) {
        throw new DashboardHttpError(401, 'missing_mattermost_token', 'A valid Mattermost session is required');
    }
    const signal = requestSignal ?? AbortSignal.timeout(config.requestTimeoutMs);
    const response = await fetchJson({
        fetchImpl,
        url: `${config.mattermostBaseUrl}/api/v4/users/me`,
        headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${normalizedToken}`,
        },
        requestSignal: signal,
        timeoutMs: config.upstreamTimeoutMs,
        upstreamName: 'Mattermost',
    });

    if (response.status === 401 || response.status === 403) {
        throw new DashboardHttpError(401, 'invalid_mattermost_token', 'The Mattermost session is invalid or expired');
    }
    if (!response.ok) {
        throw new DashboardHttpError(502, 'upstream_unavailable', 'Mattermost is unavailable');
    }

    const user = await parseJson(response, 'Mattermost');
    const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
    if (!email || typeof user.id !== 'string' || typeof user.username !== 'string') {
        throw new DashboardHttpError(401, 'invalid_mattermost_identity', 'Mattermost did not return a valid user identity');
    }

    return {
        mattermost_user_id: user.id,
        username: user.username,
        email,
    };
};

const buildResourceUrl = ({config, doctype, fields, filters, limitStart, limitPageLength}) => {
    const url = new URL(`/api/resource/${encodeURIComponent(doctype)}`, `${config.erpnextBaseUrl}/`);
    url.searchParams.set('fields', JSON.stringify(fields));
    url.searchParams.set('filters', JSON.stringify(filters));
    url.searchParams.set('limit_start', String(limitStart));
    url.searchParams.set('limit_page_length', String(limitPageLength));
    url.searchParams.set('order_by', 'modified desc');
    return url;
};

const erpnextHeaders = (config) => ({
    Accept: 'application/json',
    Authorization: `token ${config.erpnextApiKey}:${config.erpnextApiSecret}`,
    'Content-Type': 'application/json',
});

const invalidUpstreamRecord = () => new DashboardHttpError(502, 'invalid_upstream_response', 'ERPNext returned an invalid response');

const selectAllowedFields = (record, fields, requiredFields) => {
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
        throw invalidUpstreamRecord();
    }
    const selected = {};
    for (const field of fields) {
        const value = record[field];
        if (value === null || value === undefined) {
            continue;
        }
        const valid = NUMERIC_FIELDS.has(field) ? typeof value === 'number' && Number.isFinite(value) : typeof value === 'string';
        if (!valid) {
            throw invalidUpstreamRecord();
        }
        selected[field] = value;
    }
    for (const field of requiredFields) {
        if (typeof selected[field] !== 'string' || !selected[field].trim()) {
            throw invalidUpstreamRecord();
        }
    }
    return selected;
};

const fetchResourcePage = async ({config, fetchImpl, requestSignal, doctype, fields, filters, requiredFields = ['name'], limitStart, limitPageLength}) => {
    const response = await fetchJson({
        fetchImpl,
        url: buildResourceUrl({config, doctype, fields, filters, limitStart, limitPageLength}),
        headers: erpnextHeaders(config),
        requestSignal,
        timeoutMs: config.upstreamTimeoutMs,
        upstreamName: 'ERPNext',
    });
    if (!response.ok) {
        throw new DashboardHttpError(502, 'upstream_unavailable', 'ERPNext is unavailable');
    }
    const body = await parseJson(response, 'ERPNext');
    if (!Array.isArray(body.data)) {
        throw new DashboardHttpError(502, 'invalid_upstream_response', 'ERPNext returned an invalid response');
    }
    return body.data.map((record) => selectAllowedFields(record, fields, requiredFields));
};

const findEnabledErpnextUser = async ({config, fetchImpl, requestSignal, email}) => {
    const users = await fetchResourcePage({
        config,
        fetchImpl,
        requestSignal,
        doctype: 'User',
        fields: ['name', 'enabled', 'full_name'],
        filters: [
            ['name', '=', email],
            ['enabled', '=', 1],
        ],
        limitStart: 0,
        limitPageLength: 1,
    });
    if (users.length !== 1) {
        throw new DashboardHttpError(403, 'erpnext_user_not_found', 'No enabled ERPNext account is linked to this Mattermost user');
    }
    return users[0];
};

const recordLimitExceeded = () => new DashboardHttpError(502, 'record_limit_exceeded', 'ERPNext returned more dashboard records than the configured safe limit');

const fetchAllResources = async ({config, fetchImpl, requestSignal, doctype, fields, filters, requiredFields = ['name'], maxRecords = config.erpnextMaxRecords}) => {
    const records = new Map();
    let limitStart = 0;
    while (records.size < maxRecords) {
        const remaining = maxRecords - records.size;
        const limitPageLength = Math.min(config.erpnextPageSize, remaining);
        const page = await fetchResourcePage({
            config,
            fetchImpl,
            requestSignal,
            doctype,
            fields,
            filters,
            requiredFields,
            limitStart,
            limitPageLength,
        });
        limitStart += page.length;
        for (const record of page) {
            if (!records.has(record.name)) {
                records.set(record.name, record);
            }
        }
        if (page.length < limitPageLength) {
            return Array.from(records.values());
        }
    }

    while (true) {
        const overflow = await fetchResourcePage({
            config,
            fetchImpl,
            requestSignal,
            doctype,
            fields,
            filters,
            requiredFields,
            limitStart,
            limitPageLength: 1,
        });
        if (overflow.length === 0) {
            return Array.from(records.values());
        }
        limitStart += overflow.length;
        if (overflow.some((record) => !records.has(record.name))) {
            throw recordLimitExceeded();
        }
    }
};

const chunkItems = (items, chunkSize) => {
    const chunks = [];
    for (let index = 0; index < items.length; index += chunkSize) {
        chunks.push(items.slice(index, index + chunkSize));
    }
    return chunks;
};

const getTaskFields = (channelField) => channelField ? Array.from(new Set([...TASK_FIELDS, channelField])) : TASK_FIELDS;

const normalizeTaskChannelField = (task, configuredChannelField) => {
    if (!configuredChannelField || configuredChannelField === 'mattermost_channel_id' || !(configuredChannelField in task)) {
        return task;
    }
    const normalized = {...task, mattermost_channel_id: task[configuredChannelField]};
    if (!TASK_FIELDS.includes(configuredChannelField)) {
        delete normalized[configuredChannelField];
    }
    return normalized;
};

const fetchTasksForProjects = async ({config, fetchImpl, requestSignal, projects}) => {
    const projectNames = Array.from(new Set(projects.map((project) => project.name)));
    if (projectNames.length === 0) {
        return [];
    }

    const tasks = new Map();
    const taskFields = getTaskFields(config.erpnextTaskChannelField);
    const projectChunks = chunkItems(projectNames, config.erpnextTaskProjectChunkSize);
    for (const projectChunk of projectChunks) {
        const filters = [['project', 'in', projectChunk]];
        const remaining = config.erpnextMaxRecords - tasks.size;
        if (remaining === 0) {
            const overflow = await fetchResourcePage({
                config,
                fetchImpl,
                requestSignal,
                doctype: 'Task',
                fields: taskFields,
                filters,
                requiredFields: ['name', 'project'],
                limitStart: 0,
                limitPageLength: 1,
            });
            if (overflow.length > 0) {
                throw recordLimitExceeded();
            }
            continue;
        }

        const chunkTasks = await fetchAllResources({
            config,
            fetchImpl,
            requestSignal,
            doctype: 'Task',
            fields: taskFields,
            filters,
            requiredFields: ['name', 'project'],
            maxRecords: remaining,
        });
        const allowedProjects = new Set(projectChunk);
        for (const rawTask of chunkTasks) {
            const task = normalizeTaskChannelField(rawTask, config.erpnextTaskChannelField);
            if (!allowedProjects.has(task.project)) {
                throw invalidUpstreamRecord();
            }
            if (!tasks.has(task.name)) {
                tasks.set(task.name, task);
            }
        }
    }

    return Array.from(tasks.values()).sort((left, right) => (right.modified ?? '').localeCompare(left.modified ?? ''));
};

const mapOperationField = ({field, titleField, userField}) => {
    if (field === 'operation_title') {
        return titleField;
    }
    if (field === 'client_user') {
        return userField;
    }
    return field;
};

const getJobFields = ({titleField, userField}) => Array.from(new Set([
    ...JOB_FIELDS,
    ...JOB_OPERATION_FIELDS.map((field) => mapOperationField({field, titleField, userField})),
]));

const pickFields = (record, fields) => {
    const selected = {};
    for (const field of fields) {
        if (field in record) {
            selected[field] = record[field];
        }
    }
    return selected;
};

const getStringField = (record, field) => typeof record[field] === 'string' ? record[field] : undefined;

const deriveOperationFromJob = (job, {titleField, userField}) => {
    const operation = {
        name: job.name,
        lpo_job: job.name,
    };

    const operationTitle = getStringField(job, titleField) ?? getStringField(job, 'operation_title') ?? getStringField(job, 'job_title');
    if (operationTitle) {
        operation.operation_title = operationTitle;
    }

    const clientUser = getStringField(job, userField) ?? getStringField(job, 'client_user');
    if (clientUser) {
        operation.client_user = clientUser;
    }

    for (const field of OPERATION_FIELDS) {
        if (field === 'name' || field === 'operation_title' || field === 'lpo_job' || field === 'client_user') {
            continue;
        }
        const value = getStringField(job, field);
        if (value) {
            operation[field] = value;
        }
    }

    return operation;
};

const getOperationsFromJobs = (jobs, config) => jobs.map((job) => deriveOperationFromJob(job, {
    titleField: config.lpoOperationTitleField,
    userField: config.lpoOperationUserField,
}));

const getMobileJobs = (jobs) => jobs.map((job) => pickFields(job, JOB_FIELDS));

const normalizeOperationFields = (operation, {titleField, userField}) => {
    const normalized = {...operation};
    if (titleField !== 'operation_title' && titleField in normalized) {
        normalized.operation_title = normalized[titleField];
        if (!OPERATION_FIELDS.includes(titleField)) {
            delete normalized[titleField];
        }
    }
    if (userField !== 'client_user' && userField in normalized) {
        normalized.client_user = normalized[userField];
        if (!OPERATION_FIELDS.includes(userField)) {
            delete normalized[userField];
        }
    }
    return normalized;
};

export const createDashboardService = ({config, fetchImpl = fetch}) => async (mattermostToken, externalSignal) => {
    const deadlineSignal = AbortSignal.timeout(config.requestTimeoutMs);
    const requestSignal = externalSignal ? AbortSignal.any([deadlineSignal, externalSignal]) : deadlineSignal;
    const mattermostUser = await getCurrentMattermostUser({config, fetchImpl, requestSignal, token: mattermostToken});
    const erpnextUser = await findEnabledErpnextUser({config, fetchImpl, requestSignal, email: mattermostUser.email});
    const jobFields = getJobFields({
        titleField: config.lpoOperationTitleField,
        userField: config.lpoOperationUserField,
    });
    const [jobs, projects] = await Promise.all([
        fetchAllResources({
            config,
            fetchImpl,
            requestSignal,
            doctype: 'LPO Job',
            fields: jobFields,
            filters: [['client_user', '=', mattermostUser.email]],
        }),
        fetchAllResources({
            config,
            fetchImpl,
            requestSignal,
            doctype: 'Project',
            fields: PROJECT_FIELDS,
            filters: [['custom_client_user', '=', mattermostUser.email]],
        }),
    ]);
    const tasks = await fetchTasksForProjects({config, fetchImpl, requestSignal, projects});

    return {
        user: {
            ...mattermostUser,
            full_name: typeof erpnextUser.full_name === 'string' ? erpnextUser.full_name : '',
        },
        jobs: getMobileJobs(jobs),
        operations: getOperationsFromJobs(jobs, config).map((operation) => normalizeOperationFields(operation, {
            titleField: config.lpoOperationTitleField,
            userField: config.lpoOperationUserField,
        })),
        projects,
        tasks,
    };
};
