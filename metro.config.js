// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

const path = require('path');
const fs = require('fs');

const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');

const metroProjectRoot = fs.realpathSync.native(__dirname);
const defaultConfig = getDefaultConfig(metroProjectRoot);

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('metro-config').MetroConfig}
 */

// refractor 5.x moved its entry points under lib/ and language files under
// lang/, relying on package.json exports maps that Metro 0.80 doesn't support.
// We implement the exports map manually:
//   "."          -> lib/common.js
//   "./all"      -> lib/all.js
//   "./core"     -> lib/core.js
//   "./*"        -> lang/*.js  (all language files)
const refractorRoot = path.resolve(metroProjectRoot, 'node_modules/refractor');
const refractorExact = {
    'refractor': path.join(refractorRoot, 'lib/common.js'),
    'refractor/all': path.join(refractorRoot, 'lib/all.js'),
    'refractor/core': path.join(refractorRoot, 'lib/core.js'),
};

const localMattermostPackages = {
    '@mattermost/hardware-keyboard': {
        index: path.join(metroProjectRoot, 'libraries/@mattermost/hardware-keyboard/src/index.tsx'),
        src: path.join(metroProjectRoot, 'libraries/@mattermost/hardware-keyboard/src'),
    },
    '@mattermost/rnshare': {
        index: path.join(metroProjectRoot, 'libraries/@mattermost/rnshare/src/index.tsx'),
        src: path.join(metroProjectRoot, 'libraries/@mattermost/rnshare/src'),
    },
    '@mattermost/rnutils': {
        index: path.join(metroProjectRoot, 'libraries/@mattermost/rnutils/src/index.tsx'),
        src: path.join(metroProjectRoot, 'libraries/@mattermost/rnutils/src'),
    },
    '@mattermost/secure-pdf-viewer': {
        index: path.join(metroProjectRoot, 'libraries/@mattermost/secure-pdf-viewer/src/index.ts'),
        src: path.join(metroProjectRoot, 'libraries/@mattermost/secure-pdf-viewer/src'),
    },
};

const sourceExtensions = ['.tsx', '.ts', '.jsx', '.js'];

// @formatjs packages declare a wildcard export './locale-data/*' -> './locale-data/*'
// (no .js extension). Metro resolves this to the exact extensionless path which doesn't
// exist — the actual files are locale-data/<locale>.js — causing a warning for every
// locale on every Metro startup. Intercept and redirect to the real .js file.
const formatjsLocalePattern = /^@formatjs\/(intl-(?:pluralrules|numberformat|datetimeformat|listformat|relativetimeformat|displaynames))\/locale-data\/([^/]+)$/;

const config = {
    resolver: {
        emptyModulePath: path.join(metroProjectRoot, 'node_modules/metro-runtime/src/modules/empty-module.js'),
        blockList: [
            /.*\.test\.(js|jsx|ts|tsx)$/,
            /.*\.spec\.(js|jsx|ts|tsx)$/,
            /__tests__\/.*/,
            /__mocks__\/.*/,
        ],
        resolveRequest: (context, moduleName, platform) => {
            const localPackage = localMattermostPackages[moduleName];
            if (localPackage) {
                return {type: 'sourceFile', filePath: localPackage.index};
            }

            for (const [packageName, packageConfig] of Object.entries(localMattermostPackages)) {
                const srcPrefix = `${packageName}/src`;
                if (moduleName === srcPrefix) {
                    return {type: 'sourceFile', filePath: packageConfig.index};
                }

                if (moduleName.startsWith(`${srcPrefix}/`)) {
                    const sourcePath = path.join(packageConfig.src, moduleName.slice(srcPrefix.length + 1));
                    for (const extension of sourceExtensions) {
                        const filePath = `${sourcePath}${extension}`;
                        if (fs.existsSync(filePath)) {
                            return {type: 'sourceFile', filePath};
                        }
                    }
                }
            }

            if (Object.prototype.hasOwnProperty.call(refractorExact, moduleName)) {
                return {type: 'sourceFile', filePath: refractorExact[moduleName]};
            }

            // refractor/*.* -> refractor/lang/*.js  (exports "./*": "./lang/*.js")
            if (moduleName.startsWith('refractor/') && !moduleName.includes('/lang/')) {
                const lang = moduleName.slice('refractor/'.length);
                const filePath = path.join(refractorRoot, 'lang', `${lang}.js`);
                if (fs.existsSync(filePath)) {
                    return {type: 'sourceFile', filePath};
                }
            }

            // @formatjs/**/locale-data/<locale> -> locale-data/<locale>.js
            const formatjsMatch = moduleName.match(formatjsLocalePattern);
            if (formatjsMatch) {
                const [, pkg, locale] = formatjsMatch;
                const filePath = path.join(metroProjectRoot, 'node_modules/@formatjs', pkg, 'locale-data', `${locale}.js`);
                if (fs.existsSync(filePath)) {
                    return {type: 'sourceFile', filePath};
                }
            }

            return context.resolveRequest(context, moduleName, platform);
        },
    },
    projectRoot: metroProjectRoot,
    watchFolders: [],
    serializer: {
        getModulesRunBeforeMainModule: () => [
            path.join(metroProjectRoot, 'node_modules/react-native/Libraries/Core/InitializeCore.js'),
        ],
        getPolyfills: () => [
            path.join(metroProjectRoot, 'node_modules/@react-native/js-polyfills/console.js'),
            path.join(metroProjectRoot, 'node_modules/@react-native/js-polyfills/error-guard.js'),
        ],
    },
    transformer: {
        asyncRequireModulePath: path.join(metroProjectRoot, 'node_modules/metro-runtime/src/modules/asyncRequire.js'),
        unstable_allowRequireContext: true,
    },
};

module.exports = mergeConfig(defaultConfig, config);
