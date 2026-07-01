// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';

import {useTheme} from '@context/theme';
import {getHeaderOptions, useNavigationHeader} from '@hooks/navigation_header';
import CreateJob from '@screens/create_job';

export default function CreateJobRoute() {
    const theme = useTheme();

    useNavigationHeader({
        showWhenPushed: true,
        headerOptions: {
            headerTitle: 'Create Job',
            ...getHeaderOptions(theme),
        },
    });

    return <CreateJob/>;
}
