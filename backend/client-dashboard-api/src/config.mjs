const REQUIRED_ENVIRONMENT_VARIABLES = [
    'MATTERMOST_BASE_URL',
    'ERPNEXT_BASE_URL',
    'ERPNEXT_API_KEY',
    'ERPNEXT_API_SECRET',
];

const parsePositiveInteger = (value, fallback, name) => {
    const normalized = value?.trim();
    if (normalized && !/^\d+$/.test(normalized)) {
        throw new Error(`${name} must be a positive integer`);
    }
    const parsed = normalized ? Number(normalized) : fallback;
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
        throw new Error(`${name} must be a positive integer`);
    }
    return parsed;
};

const parseHttpsBaseUrl = (value, name) => {
    const url = new URL(value);
    if (url.protocol !== 'https:') {
        throw new Error(`${name} must use HTTPS`);
    }
    if (url.username || url.password || url.search || url.hash) {
        throw new Error(`${name} must not contain credentials, a query, or a fragment`);
    }
    return url.toString().replace(/\/$/, '');
};

const parseFieldName = (value, fallback, name) => {
    const parsed = value?.trim() || fallback;
    if (!/^[a-z][a-z0-9_]{0,139}$/.test(parsed)) {
        throw new Error(`${name} must be a valid ERPNext field name`);
    }
    return parsed;
};

const parseOptionalFieldName = (value, name) => {
    if (!value?.trim()) {
        return undefined;
    }
    return parseFieldName(value, '', name);
};

const firstConfiguredValue = (...values) => values.find((value) => value?.trim());

export const loadConfig = (environment = process.env) => {
    for (const name of REQUIRED_ENVIRONMENT_VARIABLES) {
        if (!environment[name]?.trim()) {
            throw new Error(`Missing required environment variable: ${name}`);
        }
    }

    const pageSize = parsePositiveInteger(environment.ERPNEXT_PAGE_SIZE, 100, 'ERPNEXT_PAGE_SIZE');
    const maxRecords = parsePositiveInteger(environment.ERPNEXT_MAX_RECORDS, 5000, 'ERPNEXT_MAX_RECORDS');
    const taskProjectChunkSize = parsePositiveInteger(environment.ERPNEXT_TASK_PROJECT_CHUNK_SIZE, 50, 'ERPNEXT_TASK_PROJECT_CHUNK_SIZE');
    if (pageSize > maxRecords) {
        throw new Error('ERPNEXT_PAGE_SIZE must not exceed ERPNEXT_MAX_RECORDS');
    }
    return Object.freeze({
        mattermostBaseUrl: parseHttpsBaseUrl(environment.MATTERMOST_BASE_URL, 'MATTERMOST_BASE_URL'),
        erpnextBaseUrl: parseHttpsBaseUrl(environment.ERPNEXT_BASE_URL, 'ERPNEXT_BASE_URL'),
        erpnextApiKey: environment.ERPNEXT_API_KEY.trim(),
        erpnextApiSecret: environment.ERPNEXT_API_SECRET.trim(),
        port: parsePositiveInteger(environment.PORT, 8787, 'PORT'),
        upstreamTimeoutMs: parsePositiveInteger(environment.UPSTREAM_TIMEOUT_MS, 10000, 'UPSTREAM_TIMEOUT_MS'),
        requestTimeoutMs: parsePositiveInteger(environment.REQUEST_TIMEOUT_MS, 12000, 'REQUEST_TIMEOUT_MS'),
        erpnextPageSize: pageSize,
        erpnextMaxRecords: maxRecords,
        erpnextTaskProjectChunkSize: taskProjectChunkSize,
        erpnextTaskChannelField: parseOptionalFieldName(environment.ERPNEXT_TASK_CHANNEL_FIELD, 'ERPNEXT_TASK_CHANNEL_FIELD'),
        lpoOperationUserField: parseFieldName(firstConfiguredValue(environment.ERPNEXT_LPO_JOB_OPERATION_USER_FIELD, environment.ERPNEXT_LPO_ENGAGEMENT_USER_FIELD, environment.ERPNEXT_LPO_OPERATION_USER_FIELD), 'client_user', 'ERPNEXT_LPO_JOB_OPERATION_USER_FIELD'),
        lpoOperationTitleField: parseFieldName(firstConfiguredValue(environment.ERPNEXT_LPO_JOB_OPERATION_TITLE_FIELD, environment.ERPNEXT_LPO_ENGAGEMENT_TITLE_FIELD, environment.ERPNEXT_LPO_OPERATION_TITLE_FIELD), 'operation_title', 'ERPNEXT_LPO_JOB_OPERATION_TITLE_FIELD'),
        maxConcurrentRequests: parsePositiveInteger(environment.MAX_CONCURRENT_REQUESTS, 100, 'MAX_CONCURRENT_REQUESTS'),
        requireHttps: environment.REQUIRE_HTTPS !== 'false',
    });
};
