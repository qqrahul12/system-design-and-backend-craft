import { Expense, Group } from '@app/schema/types';
import { request } from '@app/client/http';

export function getGroups(): Promise<Group[]> {
    return request<Group[]>('/groups');
}

export function createGroup(name: string, description: string): Promise<Group> {
    return request<Group>('/groups', 'POST', { name, description });
}

/** Joins as the logged-in user. */
export function joinGroup(groupCode: string): Promise<void> {
    return request('/groups/joinGroup', 'PUT', { groupCode });
}

export function getGroupExpenses(groupId: string): Promise<Expense[]> {
    return request<Expense[]>(`/expenses/groups/${encodeURIComponent(groupId)}`);
}
