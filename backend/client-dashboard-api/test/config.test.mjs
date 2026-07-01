import assert from 'node:assert/strict';
import {describe, it} from 'node:test';

import {loadConfig} from '../src/config.mjs';

const requiredEnvironment = {
    MATTERMOST_BASE_URL: 'https://msg.lexocrates.com',
    ERPNEXT_BASE_URL: 'https://portal.lexocrates.com',
    ERPNEXT_API_KEY: 'test-key',
    ERPNEXT_API_SECRET: 'test-secret',
};

describe('dashboard configuration', () => {
    it('uses the documented LPO Job operation section defaults', () => {
        const config = loadConfig(requiredEnvironment);

        assert.equal(config.lpoOperationUserField, 'client_user');
        assert.equal(config.lpoOperationTitleField, 'operation_title');
        assert.equal(config.erpnextTaskProjectChunkSize, 50);
        assert.equal(config.erpnextTaskChannelField, undefined);
    });

    it('accepts a validated deployment-specific LPO Job operation field schema', () => {
        const config = loadConfig({
            ...requiredEnvironment,
            ERPNEXT_LPO_JOB_OPERATION_USER_FIELD: 'custom_client_user',
            ERPNEXT_LPO_JOB_OPERATION_TITLE_FIELD: 'custom_operation_title',
            ERPNEXT_TASK_CHANNEL_FIELD: 'custom_mm_channel',
        });

        assert.equal(config.lpoOperationUserField, 'custom_client_user');
        assert.equal(config.lpoOperationTitleField, 'custom_operation_title');
        assert.equal(config.erpnextTaskChannelField, 'custom_mm_channel');
    });

    it('accepts legacy operation environment variable names', () => {
        const config = loadConfig({
            ...requiredEnvironment,
            ERPNEXT_LPO_JOB_OPERATION_USER_FIELD: ' ',
            ERPNEXT_LPO_ENGAGEMENT_USER_FIELD: ' ',
            ERPNEXT_LPO_JOB_OPERATION_TITLE_FIELD: ' ',
            ERPNEXT_LPO_ENGAGEMENT_TITLE_FIELD: ' ',
            ERPNEXT_LPO_OPERATION_USER_FIELD: 'legacy_client_user',
            ERPNEXT_LPO_OPERATION_TITLE_FIELD: 'legacy_operation_title',
        });

        assert.equal(config.lpoOperationUserField, 'legacy_client_user');
        assert.equal(config.lpoOperationTitleField, 'legacy_operation_title');
    });

    it('rejects unsafe operation field names', () => {
        assert.throws(() => loadConfig({
            ...requiredEnvironment,
            ERPNEXT_LPO_JOB_OPERATION_USER_FIELD: 'client_user[like]',
        }), /valid ERPNext field name/);
        assert.throws(() => loadConfig({
            ...requiredEnvironment,
            ERPNEXT_LPO_JOB_OPERATION_TITLE_FIELD: 'title;drop',
        }), /valid ERPNext field name/);
        assert.throws(() => loadConfig({
            ...requiredEnvironment,
            ERPNEXT_TASK_CHANNEL_FIELD: 'channel;drop',
        }), /valid ERPNext field name/);
    });

    it('rejects malformed integer settings instead of truncating them', () => {
        for (const value of ['100junk', '1.5', '1e3']) {
            assert.throws(() => loadConfig({
                ...requiredEnvironment,
                ERPNEXT_PAGE_SIZE: value,
            }), /ERPNEXT_PAGE_SIZE must be a positive integer/);
        }
    });
});
