// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

export type ClientWorkItem = {
    accent: string;
    id: string;
    label: string;
    meta: string;
    progress: number;
    status: string;
};

export type CreateClientJobInput = {
    clientName: string;
    description: string;
    dueDate: string;
    priority: string;
    serviceType: string;
    title: string;
};

type ClientDashboardState = {
    activeJobs: number;
    workItems: ClientWorkItem[];
};

export const clientSubscription = {
    activeJobLimit: 25,
    clientName: 'Lex Legal Ops',
    monthlyHours: 120,
    planName: 'Professional LPO',
    renewalDate: 'Sep 30, 2026',
    status: 'Active',
    teamSeats: 15,
};

let state: ClientDashboardState = {
    activeJobs: 18,
    workItems: [
        {
            accent: '#2F80ED',
            id: 'contract-abstraction',
            label: 'Contract abstraction',
            meta: 'Client: Lex Legal Ops',
            progress: 0.78,
            status: 'In progress',
        },
        {
            accent: '#27AE60',
            id: 'due-diligence-review',
            label: 'Due diligence review',
            meta: 'Client: Corporate M&A',
            progress: 0.46,
            status: 'Review',
        },
        {
            accent: '#F2994A',
            id: 'legal-research-memo',
            label: 'Legal research memo',
            meta: 'Client: Litigation Support',
            progress: 0.32,
            status: 'Drafting',
        },
    ],
};

const listeners = new Set<() => void>();

export function getClientDashboardState() {
    return state;
}

export function subscribeToClientDashboard(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function createClientJob(input: CreateClientJobInput) {
    let accent = '#2F80ED';
    if (input.priority === 'High') {
        accent = '#D24B4E';
    } else if (input.priority === 'Low') {
        accent = '#27AE60';
    }

    const job: ClientWorkItem = {
        accent,
        id: `client-job-${Date.now()}`,
        label: input.title,
        meta: `${input.serviceType} - Client: ${input.clientName} - Due ${input.dueDate}`,
        progress: 0.08,
        status: 'New intake',
    };

    state = {
        activeJobs: state.activeJobs + 1,
        workItems: [job, ...state.workItems],
    };
    listeners.forEach((listener) => listener());

    return job;
}
