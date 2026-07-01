// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

const fs = require('fs');
const path = require('path');

const projectRoot = fs.realpathSync.native(__dirname);
const resolveProjectPath = (relativePath) => path.join(projectRoot, relativePath);

module.exports = {
    presets: [
        ['@babel/preset-env', {targets: {node: 'current'}}],
        'babel-preset-expo',
        '@babel/preset-typescript',
    ],
    plugins: [
        '@babel/plugin-transform-runtime',
        ['@babel/plugin-proposal-decorators', {legacy: true}],
        ['@babel/plugin-transform-flow-strip-types'],
        ['@babel/plugin-transform-class-properties', {loose: true}],
        '@babel/plugin-transform-class-static-block',
        ['module-resolver', {
            root: [projectRoot],
            alias: {
                '@actions': resolveProjectPath('app/actions'),
                '@agents': resolveProjectPath('app/products/agents'),
                '@assets': resolveProjectPath('dist/assets'),
                '@boards': resolveProjectPath('app/products/boards'),
                '@calls': resolveProjectPath('app/products/calls'),
                '@client': resolveProjectPath('app/client'),
                '@components': resolveProjectPath('app/components'),
                '@constants': resolveProjectPath('app/constants'),
                '@context': resolveProjectPath('app/context'),
                '@database': resolveProjectPath('app/database'),
                '@helpers': resolveProjectPath('app/helpers'),
                '@hooks': resolveProjectPath('app/hooks'),
                '@i18n': resolveProjectPath('app/i18n'),
                '@init': resolveProjectPath('app/init'),
                '@keyboard': resolveProjectPath('app/keyboard'),
                '@managers': resolveProjectPath('app/managers'),
                '@playbooks': resolveProjectPath('app/products/playbooks'),
                '@queries': resolveProjectPath('app/queries'),
                '@routes': resolveProjectPath('app/routes'),
                '@screens': resolveProjectPath('app/screens'),
                '@services': resolveProjectPath('app/services'),
                '@share': resolveProjectPath('share_extension'),
                '@store': resolveProjectPath('app/store'),
                '@telemetry': resolveProjectPath('app/telemetry'),
                '@test': resolveProjectPath('test'),
                '@typings': resolveProjectPath('types'),
                '@utils': resolveProjectPath('app/utils'),
                '@websocket': resolveProjectPath('app/client/websocket'),
            },
        }],
        ['module:react-native-dotenv', {
            moduleName: '@env',
            path: '.env',
            blacklist: null,
            whitelist: null,
            safe: false,
            allowUndefined: true,
        }],
        'react-native-worklets/plugin',
    ],
    exclude: ['**/*.png', '**/*.jpg', '**/*.gif'],
    overrides: [
        {
            include: ['./app/**', './test/**', './share_extension/**'],

            // formatjs plugin is for build-time i18n message extraction only.
            // It rejects dynamic message IDs (e.g. error.intl.id) which appear
            // in production code that is not itself a message definition.
            // Jest sets NODE_ENV=test, so the plugin is skipped during test runs.
            env: {
                production: {plugins: [['formatjs', {idInterpolationPattern: '[sha512:contenthash:base64:6]', ast: true}]]},
                development: {plugins: [['formatjs', {idInterpolationPattern: '[sha512:contenthash:base64:6]', ast: true}]]},
            },
        },
    ],
};
