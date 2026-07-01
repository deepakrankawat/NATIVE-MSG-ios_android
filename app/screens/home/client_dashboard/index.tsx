// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {useFocusEffect} from 'expo-router';
import React, {useCallback, useRef, useState} from 'react';
import {defineMessages, type IntlShape, useIntl} from 'react-intl';
import {RefreshControl, ScrollView, Text, View} from 'react-native';
import {type Edge, SafeAreaView} from 'react-native-safe-area-context';

import {switchToChannelById} from '@actions/remote/channel';
import Button from '@components/button';
import CompassIcon from '@components/compass_icon';
import FormattedText from '@components/formatted_text';
import Loading from '@components/loading';
import LoadingError from '@components/loading_error';
import NavigationHeader from '@components/navigation_header';
import {BOTTOM_TAB_HEIGHT} from '@constants/view';
import {useServerUrl} from '@context/server';
import {useTheme} from '@context/theme';
import {useDefaultHeaderHeight} from '@hooks/header';
import {usePreventDoubleTap} from '@hooks/utils';
import {getServerCredentials} from '@init/credentials';
import {
    DashboardErrorCode,
    DashboardRequestError,
    fetchClientDashboard,
    type DashboardResponse,
    type ErpProject,
    type ErpTask,
    type LpoJob,
    type LpoOperation,
} from '@services/erpnextDashboard';
import {changeOpacity, makeStyleSheetFromTheme} from '@utils/theme';
import {typography} from '@utils/typography';

const EDGES: Edge[] = ['left', 'right'];

const messages = defineMessages({
    title: {
        id: 'client_dashboard.title',
        defaultMessage: 'Client Dashboard',
    },
    subtitle: {
        id: 'client_dashboard.subtitle',
        defaultMessage: 'Your legal work and projects',
    },
    heroEyebrow: {
        id: 'client_dashboard.hero_eyebrow',
        defaultMessage: 'Lexocrates LPO',
    },
    heroTitle: {
        id: 'client_dashboard.hero_title',
        defaultMessage: 'Welcome, {name}',
    },
    heroBody: {
        id: 'client_dashboard.hero_body',
        defaultMessage: 'Track the legal work and projects securely linked to your account.',
    },
    jobsCount: {
        id: 'client_dashboard.jobs_count',
        defaultMessage: 'LPO Jobs',
    },
    projectsCount: {
        id: 'client_dashboard.projects_count',
        defaultMessage: 'Projects',
    },
    operationsCount: {
        id: 'client_dashboard.operations_count',
        defaultMessage: 'Operations',
    },
    tasksCount: {
        id: 'client_dashboard.tasks_count',
        defaultMessage: 'Tasks',
    },
    myJobs: {
        id: 'client_dashboard.my_jobs',
        defaultMessage: 'My LPO Jobs',
    },
    myProjects: {
        id: 'client_dashboard.my_projects',
        defaultMessage: 'My Projects',
    },
    myOperations: {
        id: 'client_dashboard.my_operations',
        defaultMessage: 'My LPO Operations',
    },
    myTasks: {
        id: 'client_dashboard.my_tasks',
        defaultMessage: 'My Tasks',
    },
    noJobs: {
        id: 'client_dashboard.no_jobs',
        defaultMessage: 'You have no LPO jobs yet.',
    },
    noProjects: {
        id: 'client_dashboard.no_projects',
        defaultMessage: 'You have no projects yet.',
    },
    noOperations: {
        id: 'client_dashboard.no_operations',
        defaultMessage: 'You have no LPO operations yet.',
    },
    noTasks: {
        id: 'client_dashboard.no_tasks',
        defaultMessage: 'You have no tasks yet.',
    },
    openChannel: {
        id: 'client_dashboard.open_channel',
        defaultMessage: 'Open Mattermost Channel',
    },
    workflow: {
        id: 'client_dashboard.workflow',
        defaultMessage: 'Workflow: {workflow}',
    },
    dueDate: {
        id: 'client_dashboard.due_date',
        defaultMessage: 'Due: {date}',
    },
    matterType: {
        id: 'client_dashboard.matter_type',
        defaultMessage: 'Matter type: {matterType}',
    },
    client: {
        id: 'client_dashboard.client',
        defaultMessage: 'Client: {client}',
    },
    linkedJob: {
        id: 'client_dashboard.linked_job',
        defaultMessage: 'LPO Job: {job}',
    },
    assignedTo: {
        id: 'client_dashboard.assigned_to',
        defaultMessage: 'Assigned to: {user}',
    },
    project: {
        id: 'client_dashboard.project',
        defaultMessage: 'Project: {project}',
    },
    priority: {
        id: 'client_dashboard.priority',
        defaultMessage: 'Priority: {priority}',
    },
    projectDates: {
        id: 'client_dashboard.project_dates',
        defaultMessage: '{startDate} – {endDate}',
    },
    completion: {
        id: 'client_dashboard.completion',
        defaultMessage: '{percent}% complete',
    },
    errorTitle: {
        id: 'client_dashboard.error_title',
        defaultMessage: 'Dashboard unavailable',
    },
    errorDefault: {
        id: 'client_dashboard.error_default',
        defaultMessage: 'We could not load your dashboard. Please try again.',
    },
    errorSession: {
        id: 'client_dashboard.error_session',
        defaultMessage: 'Your Mattermost session has expired. Please sign in again.',
    },
    errorNotLinked: {
        id: 'client_dashboard.error_not_linked',
        defaultMessage: 'Your Mattermost account is not linked to an enabled ERPNext user.',
    },
    errorTimeout: {
        id: 'client_dashboard.error_timeout',
        defaultMessage: 'The dashboard request timed out. Please try again.',
    },
});

const getStyleSheet = makeStyleSheetFromTheme((theme: Theme) => ({
    flex: {
        flex: 1,
        backgroundColor: theme.centerChannelBg,
    },
    content: {
        paddingHorizontal: 20,
        paddingBottom: BOTTOM_TAB_HEIGHT + 28,
    },
    loading: {
        alignItems: 'center',
        flex: 1,
        justifyContent: 'center',
    },
    stateContainer: {
        backgroundColor: theme.sidebarBg,
        flex: 1,
    },
    hero: {
        backgroundColor: theme.sidebarBg,
        borderRadius: 24,
        marginBottom: 18,
        padding: 20,
    },
    eyebrow: {
        color: changeOpacity(theme.sidebarHeaderTextColor, 0.72),
        marginBottom: 8,
        textTransform: 'uppercase',
        ...typography('Body', 50, 'SemiBold'),
    },
    heroTitle: {
        color: theme.sidebarHeaderTextColor,
        marginBottom: 8,
        ...typography('Heading', 700, 'SemiBold'),
    },
    heroBody: {
        color: changeOpacity(theme.sidebarHeaderTextColor, 0.72),
        ...typography('Body', 100, 'Regular'),
    },
    stats: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 18,
    },
    statCard: {
        alignItems: 'center',
        backgroundColor: changeOpacity(theme.buttonBg, 0.08),
        borderColor: changeOpacity(theme.buttonBg, 0.18),
        borderRadius: 18,
        borderWidth: 1,
        flexBasis: '45%',
        flexGrow: 1,
        padding: 16,
    },
    statValue: {
        color: theme.buttonBg,
        marginTop: 8,
        ...typography('Heading', 600, 'SemiBold'),
    },
    statLabel: {
        color: changeOpacity(theme.centerChannelColor, 0.68),
        marginTop: 2,
        ...typography('Body', 75, 'SemiBold'),
    },
    sectionTitle: {
        color: theme.centerChannelColor,
        marginBottom: 12,
        marginTop: 6,
        ...typography('Heading', 300, 'SemiBold'),
    },
    card: {
        backgroundColor: changeOpacity(theme.centerChannelColor, 0.04),
        borderColor: changeOpacity(theme.centerChannelColor, 0.1),
        borderRadius: 18,
        borderWidth: 1,
        marginBottom: 12,
        padding: 16,
    },
    cardHeader: {
        alignItems: 'flex-start',
        flexDirection: 'row',
        gap: 10,
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    cardHeading: {
        flex: 1,
    },
    cardTitle: {
        color: theme.centerChannelColor,
        ...typography('Body', 200, 'SemiBold'),
    },
    cardId: {
        color: changeOpacity(theme.centerChannelColor, 0.56),
        marginTop: 3,
        ...typography('Body', 50, 'Regular'),
    },
    statusPill: {
        backgroundColor: changeOpacity(theme.buttonBg, 0.12),
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    statusText: {
        color: theme.buttonBg,
        ...typography('Body', 50, 'SemiBold'),
    },
    metadata: {
        color: changeOpacity(theme.centerChannelColor, 0.68),
        marginBottom: 6,
        ...typography('Body', 75, 'Regular'),
    },
    progressHeader: {
        alignItems: 'center',
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 8,
    },
    progressText: {
        color: theme.buttonBg,
        ...typography('Body', 75, 'SemiBold'),
    },
    progressTrack: {
        backgroundColor: changeOpacity(theme.centerChannelColor, 0.12),
        borderRadius: 999,
        height: 8,
        marginTop: 8,
        overflow: 'hidden',
    },
    progressFill: {
        backgroundColor: theme.buttonBg,
        borderRadius: 999,
        height: 8,
    },
    channelButton: {
        marginTop: 12,
    },
    errorBanner: {
        alignItems: 'center',
        backgroundColor: changeOpacity(theme.dndIndicator, 0.08),
        borderColor: changeOpacity(theme.dndIndicator, 0.24),
        borderRadius: 14,
        borderWidth: 1,
        flexDirection: 'row',
        gap: 10,
        marginBottom: 18,
        padding: 12,
    },
    errorBannerText: {
        color: theme.centerChannelColor,
        flex: 1,
        ...typography('Body', 75, 'Regular'),
    },
    emptyCard: {
        alignItems: 'center',
        backgroundColor: changeOpacity(theme.centerChannelColor, 0.04),
        borderRadius: 18,
        marginBottom: 18,
        padding: 24,
    },
    emptyText: {
        color: changeOpacity(theme.centerChannelColor, 0.64),
        marginTop: 10,
        textAlign: 'center',
        ...typography('Body', 100, 'Regular'),
    },
}));

type CardProps<T> = {
    item: T;
    onOpenChannel: (channelId: string) => void;
    theme: Theme;
};

const formatDate = (value: string, intl: IntlShape) => {
    const dateOnlyParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!dateOnlyParts) {
        return value;
    }
    const date = new Date(
        Number.parseInt(dateOnlyParts[1], 10),
        Number.parseInt(dateOnlyParts[2], 10) - 1,
        Number.parseInt(dateOnlyParts[3], 10),
    );
    return intl.formatDate(date, {day: 'numeric', month: 'short', year: 'numeric'});
};

function JobCard({item, onOpenChannel, theme}: CardProps<LpoJob>) {
    const intl = useIntl();
    const styles = getStyleSheet(theme);
    const openChannel = usePreventDoubleTap(useCallback(() => {
        if (item.mattermost_channel_id) {
            onOpenChannel(item.mattermost_channel_id);
        }
    }, [item.mattermost_channel_id, onOpenChannel]));

    return (
        <View
            style={styles.card}
            testID={`client_dashboard.job.${item.name}`}
        >
            <View style={styles.cardHeader}>
                <View style={styles.cardHeading}>
                    <Text style={styles.cardTitle}>{item.job_title || item.name}</Text>
                    <Text style={styles.cardId}>{item.name}</Text>
                </View>
                {item.status &&
                    <View style={styles.statusPill}>
                        <Text style={styles.statusText}>{item.status}</Text>
                    </View>
                }
            </View>
            {item.workflow_state &&
                <FormattedText
                    {...messages.workflow}
                    style={styles.metadata}
                    values={{workflow: item.workflow_state}}
                />
            }
            {item.due_date &&
                <FormattedText
                    {...messages.dueDate}
                    style={styles.metadata}
                    values={{date: formatDate(item.due_date, intl)}}
                />
            }
            {item.matter_type &&
                <FormattedText
                    {...messages.matterType}
                    style={styles.metadata}
                    values={{matterType: item.matter_type}}
                />
            }
            {item.client &&
                <FormattedText
                    {...messages.client}
                    style={styles.metadata}
                    values={{client: item.client}}
                />
            }
            {item.mattermost_channel_id &&
                <Button
                    buttonContainerStyle={styles.channelButton}
                    emphasis='tertiary'
                    iconName='message-text-outline'
                    onPress={openChannel}
                    text={intl.formatMessage(messages.openChannel)}
                    theme={theme}
                    testID={`client_dashboard.job.${item.name}.channel.button`}
                />
            }
        </View>
    );
}

function ProjectCard({item, onOpenChannel, theme}: CardProps<ErpProject>) {
    const intl = useIntl();
    const styles = getStyleSheet(theme);
    const percentComplete = typeof item.percent_complete === 'number' ? Math.min(Math.max(item.percent_complete, 0), 100) : 0;
    const openChannel = usePreventDoubleTap(useCallback(() => {
        if (item.mattermost_channel_id) {
            onOpenChannel(item.mattermost_channel_id);
        }
    }, [item.mattermost_channel_id, onOpenChannel]));

    return (
        <View
            style={styles.card}
            testID={`client_dashboard.project.${item.name}`}
        >
            <View style={styles.cardHeader}>
                <View style={styles.cardHeading}>
                    <Text style={styles.cardTitle}>{item.project_name || item.name}</Text>
                    <Text style={styles.cardId}>{item.name}</Text>
                </View>
                {item.status &&
                    <View style={styles.statusPill}>
                        <Text style={styles.statusText}>{item.status}</Text>
                    </View>
                }
            </View>
            {item.expected_start_date && item.expected_end_date &&
                <FormattedText
                    {...messages.projectDates}
                    style={styles.metadata}
                    values={{
                        startDate: formatDate(item.expected_start_date, intl),
                        endDate: formatDate(item.expected_end_date, intl),
                    }}
                />
            }
            {typeof item.percent_complete === 'number' &&
                <>
                    <View style={styles.progressHeader}>
                        <FormattedText
                            {...messages.completion}
                            style={styles.progressText}
                            values={{percent: percentComplete}}
                        />
                    </View>
                    <View style={styles.progressTrack}>
                        <View style={[styles.progressFill, {width: `${percentComplete}%`}]}/>
                    </View>
                </>
            }
            {item.mattermost_channel_id &&
                <Button
                    buttonContainerStyle={styles.channelButton}
                    emphasis='tertiary'
                    iconName='message-text-outline'
                    onPress={openChannel}
                    text={intl.formatMessage(messages.openChannel)}
                    theme={theme}
                    testID={`client_dashboard.project.${item.name}.channel.button`}
                />
            }
        </View>
    );
}

function OperationCard({item, onOpenChannel, theme}: CardProps<LpoOperation>) {
    const intl = useIntl();
    const styles = getStyleSheet(theme);
    const openChannel = usePreventDoubleTap(useCallback(() => {
        if (item.mattermost_channel_id) {
            onOpenChannel(item.mattermost_channel_id);
        }
    }, [item.mattermost_channel_id, onOpenChannel]));

    return (
        <View
            style={styles.card}
            testID={`client_dashboard.operation.${item.name}`}
        >
            <View style={styles.cardHeader}>
                <View style={styles.cardHeading}>
                    <Text style={styles.cardTitle}>{item.operation_title || item.name}</Text>
                    <Text style={styles.cardId}>{item.name}</Text>
                </View>
                {item.status &&
                    <View style={styles.statusPill}>
                        <Text style={styles.statusText}>{item.status}</Text>
                    </View>
                }
            </View>
            {item.lpo_job &&
                <FormattedText
                    {...messages.linkedJob}
                    style={styles.metadata}
                    values={{job: item.lpo_job}}
                />
            }
            {item.workflow_state &&
                <FormattedText
                    {...messages.workflow}
                    style={styles.metadata}
                    values={{workflow: item.workflow_state}}
                />
            }
            {item.assigned_to &&
                <FormattedText
                    {...messages.assignedTo}
                    style={styles.metadata}
                    values={{user: item.assigned_to}}
                />
            }
            {item.due_date &&
                <FormattedText
                    {...messages.dueDate}
                    style={styles.metadata}
                    values={{date: formatDate(item.due_date, intl)}}
                />
            }
            {item.mattermost_channel_id &&
                <Button
                    buttonContainerStyle={styles.channelButton}
                    emphasis='tertiary'
                    iconName='message-text-outline'
                    onPress={openChannel}
                    text={intl.formatMessage(messages.openChannel)}
                    theme={theme}
                    testID={`client_dashboard.operation.${item.name}.channel.button`}
                />
            }
        </View>
    );
}

function TaskCard({item, onOpenChannel, theme}: CardProps<ErpTask>) {
    const intl = useIntl();
    const styles = getStyleSheet(theme);
    const progress = typeof item.progress === 'number' ? Math.min(Math.max(item.progress, 0), 100) : undefined;
    const openChannel = usePreventDoubleTap(useCallback(() => {
        if (item.mattermost_channel_id) {
            onOpenChannel(item.mattermost_channel_id);
        }
    }, [item.mattermost_channel_id, onOpenChannel]));

    return (
        <View
            style={styles.card}
            testID={`client_dashboard.task.${item.name}`}
        >
            <View style={styles.cardHeader}>
                <View style={styles.cardHeading}>
                    <Text style={styles.cardTitle}>{item.subject || item.name}</Text>
                    <Text style={styles.cardId}>{item.name}</Text>
                </View>
                {item.status &&
                    <View style={styles.statusPill}>
                        <Text style={styles.statusText}>{item.status}</Text>
                    </View>
                }
            </View>
            {item.project &&
                <FormattedText
                    {...messages.project}
                    style={styles.metadata}
                    values={{project: item.project}}
                />
            }
            {item.priority &&
                <FormattedText
                    {...messages.priority}
                    style={styles.metadata}
                    values={{priority: item.priority}}
                />
            }
            {item.exp_end_date &&
                <FormattedText
                    {...messages.dueDate}
                    style={styles.metadata}
                    values={{date: formatDate(item.exp_end_date, intl)}}
                />
            }
            {typeof progress === 'number' &&
                <>
                    <View style={styles.progressHeader}>
                        <FormattedText
                            {...messages.completion}
                            style={styles.progressText}
                            values={{percent: progress}}
                        />
                    </View>
                    <View style={styles.progressTrack}>
                        <View style={[styles.progressFill, {width: `${progress}%`}]}/>
                    </View>
                </>
            }
            {item.mattermost_channel_id &&
                <Button
                    buttonContainerStyle={styles.channelButton}
                    emphasis='tertiary'
                    iconName='message-text-outline'
                    onPress={openChannel}
                    text={intl.formatMessage(messages.openChannel)}
                    theme={theme}
                    testID={`client_dashboard.task.${item.name}.channel.button`}
                />
            }
        </View>
    );
}

const getErrorMessage = (error: DashboardRequestError | undefined, intl: IntlShape) => {
    if (error?.code === DashboardErrorCode.InvalidSession) {
        return intl.formatMessage(messages.errorSession);
    }
    if (error?.code === DashboardErrorCode.NotLinked) {
        return intl.formatMessage(messages.errorNotLinked);
    }
    if (error?.code === DashboardErrorCode.Timeout) {
        return intl.formatMessage(messages.errorTimeout);
    }
    return intl.formatMessage(messages.errorDefault);
};

function ClientDashboard() {
    const intl = useIntl();
    const serverUrl = useServerUrl();
    const theme = useTheme();
    const styles = getStyleSheet(theme);
    const defaultHeaderHeight = useDefaultHeaderHeight();
    const requestId = useRef(0);
    const requestController = useRef<AbortController | undefined>(undefined);
    const [dashboard, setDashboard] = useState<DashboardResponse>();
    const [error, setError] = useState<DashboardRequestError>();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const loadDashboard = useCallback(async (isRefresh = false) => {
        requestController.current?.abort();
        const abortController = new AbortController();
        requestController.current = abortController;
        const currentRequestId = requestId.current + 1;
        requestId.current = currentRequestId;
        if (isRefresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
            setDashboard(undefined);
        }
        setError(undefined);

        try {
            const credentials = await getServerCredentials(serverUrl);
            if (!credentials?.token) {
                throw new DashboardRequestError(DashboardErrorCode.InvalidSession, 401);
            }
            const nextDashboard = await fetchClientDashboard(credentials.token, abortController.signal);
            if (requestId.current === currentRequestId) {
                setDashboard(nextDashboard);
            }
        } catch (loadError) {
            if (requestId.current === currentRequestId) {
                const dashboardError = loadError instanceof DashboardRequestError ? loadError : new DashboardRequestError(DashboardErrorCode.Unavailable);
                if (dashboardError.code === DashboardErrorCode.Cancelled) {
                    return;
                }
                if (dashboardError.code === DashboardErrorCode.InvalidSession || dashboardError.code === DashboardErrorCode.NotLinked) {
                    setDashboard(undefined);
                }
                setError(dashboardError);
            }
        } finally {
            if (requestId.current === currentRequestId) {
                setLoading(false);
                setRefreshing(false);
                requestController.current = undefined;
            }
        }
    }, [serverUrl]);

    useFocusEffect(useCallback(() => {
        loadDashboard();
        return () => {
            requestId.current += 1;
            requestController.current?.abort();
            requestController.current = undefined;
        };
    }, [loadDashboard]));

    const retry = usePreventDoubleTap(useCallback(() => {
        loadDashboard();
    }, [loadDashboard]));
    const refresh = useCallback(() => {
        loadDashboard(true);
    }, [loadDashboard]);
    const openChannel = useCallback((channelId: string) => {
        switchToChannelById(serverUrl, channelId);
    }, [serverUrl]);

    let body;
    if (loading && !dashboard) {
        body = (
            <Loading
                color={theme.buttonBg}
                containerStyle={styles.loading}
                size='large'
                testID='client_dashboard.loading'
            />
        );
    } else if (error && !dashboard) {
        body = (
            <View
                style={styles.stateContainer}
                testID='client_dashboard.error'
            >
                <LoadingError
                    loading={false}
                    message={getErrorMessage(error, intl)}
                    onRetry={retry}
                    title={intl.formatMessage(messages.errorTitle)}
                />
            </View>
        );
    } else if (dashboard) {
        const displayName = dashboard.user.full_name || dashboard.user.username;
        let jobsContent;
        if (dashboard.jobs.length === 0) {
            jobsContent = (
                <View
                    style={styles.emptyCard}
                    testID='client_dashboard.jobs.empty'
                >
                    <CompassIcon
                        color={changeOpacity(theme.centerChannelColor, 0.48)}
                        name='file-text-outline'
                        size={28}
                    />
                    <FormattedText
                        {...messages.noJobs}
                        style={styles.emptyText}
                    />
                </View>

            );
        } else {
            jobsContent = dashboard.jobs.map((job) => (
                <JobCard
                    item={job}
                    key={job.name}
                    onOpenChannel={openChannel}
                    theme={theme}
                />
            ));
        }

        let operationsContent;
        if (dashboard.operations.length === 0) {
            operationsContent = (
                <View
                    style={styles.emptyCard}
                    testID='client_dashboard.operations.empty'
                >
                    <CompassIcon
                        color={changeOpacity(theme.centerChannelColor, 0.48)}
                        name='playlist-check'
                        size={28}
                    />
                    <FormattedText
                        {...messages.noOperations}
                        style={styles.emptyText}
                    />
                </View>
            );
        } else {
            operationsContent = dashboard.operations.map((operation) => (
                <OperationCard
                    item={operation}
                    key={operation.name}
                    onOpenChannel={openChannel}
                    theme={theme}
                />
            ));
        }

        let projectsContent;
        if (dashboard.projects.length === 0) {
            projectsContent = (
                <View
                    style={styles.emptyCard}
                    testID='client_dashboard.projects.empty'
                >
                    <CompassIcon
                        color={changeOpacity(theme.centerChannelColor, 0.48)}
                        name='folder-outline'
                        size={28}
                    />
                    <FormattedText
                        {...messages.noProjects}
                        style={styles.emptyText}
                    />
                </View>
            );
        } else {
            projectsContent = dashboard.projects.map((project) => (
                <ProjectCard
                    item={project}
                    key={project.name}
                    onOpenChannel={openChannel}
                    theme={theme}
                />
            ));
        }

        let tasksContent;
        if (dashboard.tasks.length === 0) {
            tasksContent = (
                <View
                    style={styles.emptyCard}
                    testID='client_dashboard.tasks.empty'
                >
                    <CompassIcon
                        color={changeOpacity(theme.centerChannelColor, 0.48)}
                        name='checkbox-marked'
                        size={28}
                    />
                    <FormattedText
                        {...messages.noTasks}
                        style={styles.emptyText}
                    />
                </View>
            );
        } else {
            tasksContent = dashboard.tasks.map((task) => (
                <TaskCard
                    item={task}
                    key={task.name}
                    onOpenChannel={openChannel}
                    theme={theme}
                />
            ));
        }

        body = (
            <ScrollView
                contentContainerStyle={[styles.content, {paddingTop: defaultHeaderHeight + 18}]}
                refreshControl={
                    <RefreshControl
                        colors={[theme.buttonBg]}
                        onRefresh={refresh}
                        refreshing={refreshing}
                        testID='client_dashboard.refresh'
                        tintColor={theme.buttonBg}
                    />
                }
                showsVerticalScrollIndicator={false}
                testID='client_dashboard.scroll_view'
            >
                <View style={styles.hero}>
                    <FormattedText
                        {...messages.heroEyebrow}
                        style={styles.eyebrow}
                    />
                    <FormattedText
                        {...messages.heroTitle}
                        style={styles.heroTitle}
                        values={{name: displayName}}
                    />
                    <FormattedText
                        {...messages.heroBody}
                        style={styles.heroBody}
                    />
                </View>

                {error &&
                    <View
                        style={styles.errorBanner}
                        testID='client_dashboard.refresh_error'
                    >
                        <Text style={styles.errorBannerText}>{getErrorMessage(error, intl)}</Text>
                        <Button
                            emphasis='tertiary'
                            onPress={retry}
                            size='s'
                            text={intl.formatMessage({id: 'loading_error.retry', defaultMessage: 'Retry'})}
                            theme={theme}
                            testID='client_dashboard.refresh_error.retry.button'
                        />
                    </View>
                }

                <View style={styles.stats}>
                    <View style={styles.statCard}>
                        <CompassIcon
                            color={theme.buttonBg}
                            name='file-text-outline'
                            size={22}
                        />
                        <Text style={styles.statValue}>{dashboard.jobs.length}</Text>
                        <FormattedText
                            {...messages.jobsCount}
                            style={styles.statLabel}
                        />
                    </View>
                    <View style={styles.statCard}>
                        <CompassIcon
                            color={theme.buttonBg}
                            name='folder-outline'
                            size={22}
                        />
                        <Text style={styles.statValue}>{dashboard.projects.length}</Text>
                        <FormattedText
                            {...messages.projectsCount}
                            style={styles.statLabel}
                        />
                    </View>
                    <View style={styles.statCard}>
                        <CompassIcon
                            color={theme.buttonBg}
                            name='playlist-check'
                            size={22}
                        />
                        <Text style={styles.statValue}>{dashboard.operations.length}</Text>
                        <FormattedText
                            {...messages.operationsCount}
                            style={styles.statLabel}
                        />
                    </View>
                    <View style={styles.statCard}>
                        <CompassIcon
                            color={theme.buttonBg}
                            name='checkbox-marked'
                            size={22}
                        />
                        <Text style={styles.statValue}>{dashboard.tasks.length}</Text>
                        <FormattedText
                            {...messages.tasksCount}
                            style={styles.statLabel}
                        />
                    </View>
                </View>

                <FormattedText
                    {...messages.myJobs}
                    style={styles.sectionTitle}
                />
                {jobsContent}

                <FormattedText
                    {...messages.myOperations}
                    style={styles.sectionTitle}
                />
                {operationsContent}

                <FormattedText
                    {...messages.myProjects}
                    style={styles.sectionTitle}
                />
                {projectsContent}

                <FormattedText
                    {...messages.myTasks}
                    style={styles.sectionTitle}
                />
                {tasksContent}
            </ScrollView>
        );
    }

    return (
        <SafeAreaView
            edges={EDGES}
            style={styles.flex}
            testID='client_dashboard.screen'
        >
            <NavigationHeader
                hasSearch={false}
                isLargeTitle={false}
                showBackButton={false}
                subtitle={intl.formatMessage(messages.subtitle)}
                title={intl.formatMessage(messages.title)}
            />
            {body}
        </SafeAreaView>
    );
}

export default ClientDashboard;
