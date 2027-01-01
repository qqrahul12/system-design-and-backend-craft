import { request } from '@app/client/http';

export async function login(email: string, password: string): Promise<{ success: boolean; message: string }> {
    try {
        const data = await request<{ message: string }>('/user/login', 'POST', { email, password });
        return { success: true, message: data.message };
    } catch (err) {
        return { success: false, message: err instanceof Error ? err.message : 'Network error' };
    }
}

/** Registers the user, who is logged in afterwards. */
export function createUser(user: {
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    password: string;
}): Promise<void> {
    return request('/user', 'POST', user);
}
