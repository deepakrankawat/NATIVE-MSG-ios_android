// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React, {useCallback, useState} from 'react';
import {
    Alert,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    Text,
    View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';

import Button from '@components/button';
import FloatingTextInput from '@components/floating_input/floating_text_input_label';
import {useTheme} from '@context/theme';
import {navigateBack} from '@screens/navigation';
import {clientSubscription, createClientJob} from '@store/client_dashboard_store';
import {changeOpacity, makeStyleSheetFromTheme} from '@utils/theme';
import {typography} from '@utils/typography';

const SERVICE_TYPES = ['Contract Review', 'Legal Research', 'Due Diligence', 'Compliance'];
const PRIORITIES = ['Low', 'Normal', 'High'];

type FieldErrors = {
    clientName?: string;
    dueDate?: string;
    title?: string;
};

const getStyles = makeStyleSheetFromTheme((theme: Theme) => ({
    flex: {
        backgroundColor: theme.centerChannelBg,
        flex: 1,
    },
    content: {
        padding: 20,
        paddingBottom: 40,
    },
    intro: {
        color: changeOpacity(theme.centerChannelColor, 0.64),
        marginBottom: 20,
        ...typography('Body', 100, 'Regular'),
    },
    field: {
        marginBottom: 16,
    },
    sectionLabel: {
        color: theme.centerChannelColor,
        marginBottom: 10,
        ...typography('Body', 100, 'SemiBold'),
    },
    choices: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginBottom: 20,
    },
    choice: {
        borderColor: changeOpacity(theme.centerChannelColor, 0.16),
        borderRadius: 999,
        borderWidth: 1,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    choiceSelected: {
        backgroundColor: changeOpacity(theme.buttonBg, 0.12),
        borderColor: theme.buttonBg,
    },
    choiceText: {
        color: changeOpacity(theme.centerChannelColor, 0.72),
        ...typography('Body', 75, 'SemiBold'),
    },
    choiceTextSelected: {
        color: theme.buttonBg,
    },
    helperText: {
        color: changeOpacity(theme.centerChannelColor, 0.56),
        marginTop: 7,
        ...typography('Body', 50, 'Regular'),
    },
    button: {
        marginTop: 12,
        width: '100%',
    },
}));

function isValidDate(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function CreateJob() {
    const theme = useTheme();
    const styles = getStyles(theme);
    const [title, setTitle] = useState('');
    const [clientName, setClientName] = useState(clientSubscription.clientName);
    const [serviceType, setServiceType] = useState(SERVICE_TYPES[0]);
    const [priority, setPriority] = useState(PRIORITIES[1]);
    const [dueDate, setDueDate] = useState('');
    const [description, setDescription] = useState('');
    const [errors, setErrors] = useState<FieldErrors>({});

    const updateTitle = useCallback((value: string) => {
        setTitle(value);
        setErrors((current) => ({...current, title: undefined}));
    }, []);

    const updateClientName = useCallback((value: string) => {
        setClientName(value);
        setErrors((current) => ({...current, clientName: undefined}));
    }, []);

    const updateDueDate = useCallback((value: string) => {
        setDueDate(value);
        setErrors((current) => ({...current, dueDate: undefined}));
    }, []);

    const submit = useCallback(() => {
        const nextErrors: FieldErrors = {};
        if (!title.trim()) {
            nextErrors.title = 'Enter a job title';
        }
        if (!clientName.trim()) {
            nextErrors.clientName = 'Enter a client name';
        }
        if (!isValidDate(dueDate)) {
            nextErrors.dueDate = 'Use a valid date in YYYY-MM-DD format';
        }

        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors);
            return;
        }

        Keyboard.dismiss();
        const job = createClientJob({
            clientName: clientName.trim(),
            description: description.trim(),
            dueDate,
            priority,
            serviceType,
            title: title.trim(),
        });

        Alert.alert(
            'Job created',
            `${job.label} was added to the client dashboard.`,
            [{
                onPress: () => {
                    navigateBack();
                },
                text: 'View dashboard',
            }],
            {cancelable: false},
        );
    }, [clientName, description, dueDate, priority, serviceType, title]);

    return (
        <SafeAreaView
            edges={['left', 'right', 'bottom']}
            style={styles.flex}
            testID='create_job.screen'
        >
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.flex}
            >
                <ScrollView
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps='handled'
                    showsVerticalScrollIndicator={false}
                >
                    <Text style={styles.intro}>
                        {'Add a new legal operations job. It will appear immediately in the client work board.'}
                    </Text>

                    <View style={styles.field}>
                        <FloatingTextInput
                            autoFocus={true}
                            error={errors.title}
                            label='Job title'
                            maxLength={120}
                            onChangeText={updateTitle}
                            returnKeyType='next'
                            testID='create_job.title.input'
                            theme={theme}
                            value={title}
                        />
                    </View>

                    <View style={styles.field}>
                        <FloatingTextInput
                            error={errors.clientName}
                            label='Client'
                            maxLength={100}
                            onChangeText={updateClientName}
                            returnKeyType='next'
                            testID='create_job.client.input'
                            theme={theme}
                            value={clientName}
                        />
                    </View>

                    <Text style={styles.sectionLabel}>{'Service type'}</Text>
                    <View style={styles.choices}>
                        {SERVICE_TYPES.map((option) => {
                            const selected = serviceType === option;
                            return (
                                <Pressable
                                    key={option}
                                    accessibilityRole='button'
                                    accessibilityState={{selected}}
                                    onPress={() => setServiceType(option)}
                                    style={[styles.choice, selected && styles.choiceSelected]}
                                >
                                    <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
                                        {option}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>

                    <Text style={styles.sectionLabel}>{'Priority'}</Text>
                    <View style={styles.choices}>
                        {PRIORITIES.map((option) => {
                            const selected = priority === option;
                            return (
                                <Pressable
                                    key={option}
                                    accessibilityRole='button'
                                    accessibilityState={{selected}}
                                    onPress={() => setPriority(option)}
                                    style={[styles.choice, selected && styles.choiceSelected]}
                                >
                                    <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
                                        {option}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>

                    <View style={styles.field}>
                        <FloatingTextInput
                            error={errors.dueDate}
                            keyboardType='numbers-and-punctuation'
                            label='Due date'
                            maxLength={10}
                            onChangeText={updateDueDate}
                            placeholder='YYYY-MM-DD'
                            rawInput={true}
                            returnKeyType='next'
                            testID='create_job.due_date.input'
                            theme={theme}
                            value={dueDate}
                        />
                        {!errors.dueDate && (
                            <Text style={styles.helperText}>{'Example: 2026-06-30'}</Text>
                        )}
                    </View>

                    <View style={styles.field}>
                        <FloatingTextInput
                            label='Description'
                            maxLength={1000}
                            multiline={true}
                            multilineInputHeight={128}
                            onChangeText={setDescription}
                            placeholder='Scope, deliverables, review notes, or special instructions'
                            testID='create_job.description.input'
                            theme={theme}
                            value={description}
                        />
                    </View>

                    <Button
                        buttonContainerStyle={styles.button}
                        iconName='plus'
                        onPress={submit}
                        size='lg'
                        testID='create_job.submit.button'
                        text='Create Job'
                        theme={theme}
                    />
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

export default CreateJob;
