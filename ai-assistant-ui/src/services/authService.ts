import { apiClient } from './apiClient';
import { restartLiveStreams } from './liveStream';

export interface UserPersona {
  userId?: string;
  email: string;
  role: string;
  fullName?: string;
  name?: string;
  roleDisplayName?: string;
  membershipTier?: string;
  avatarUrl?: string;
  discountRate?: number;
  permissions?: string[];
  lastLogin?: string | null;
  isAuthenticated: boolean;
}

export interface AuthConfig {
  /** True only when the backend runs in demo mode and allows switching persona without a password. */
  demoPersonasEnabled: boolean;
}

// RFC 5322-compatible email format validator (client-side guard)
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MIN_PASSWORD_LENGTH = 8;

/** Fired after every sign-in, sign-out, persona switch or wallet change so mounted views reload. */
export const AUTH_CHANGED_EVENT = 'cinemind-auth-changed';

export function notifyAuthChanged(): void {
  if (typeof window === 'undefined') return;
  restartLiveStreams();
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}

export interface ValidationError {
  field: string;
  message: string;
}

export function validateLoginInput(email: string, password: string): ValidationError[] {
  const errors: ValidationError[] = [];
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    errors.push({ field: 'email', message: 'Email address is required.' });
  } else if (!EMAIL_REGEX.test(trimmedEmail)) {
    errors.push({ field: 'email', message: 'Please enter a valid email address (e.g. name@domain.com).' });
  }

  if (!password) {
    errors.push({ field: 'password', message: 'Password is required.' });
  }

  return errors;
}

export function validateRegisterInput(fullName: string, email: string, password: string): ValidationError[] {
  const errors: ValidationError[] = [];
  const trimmedName = fullName.trim();

  if (!trimmedName) {
    errors.push({ field: 'fullName', message: 'Full name is required.' });
  } else if (trimmedName.length < 2) {
    errors.push({ field: 'fullName', message: 'Full name must be at least 2 characters.' });
  }

  errors.push(...validateLoginInput(email, password));
  if (password && password.length < MIN_PASSWORD_LENGTH) {
    errors.push({ field: 'password', message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
  }
  return errors;
}

/**
 * The session lives in an HttpOnly cookie set by the backend. The client never stores or sends a
 * role: `permissions` on the profile only decide what the UI shows, the backend enforces access.
 */
export const authService = {
  getCurrentUser: (): Promise<UserPersona> => apiClient.get<UserPersona>('/api/v1/auth/me'),

  getConfig: (): Promise<AuthConfig> => apiClient.get<AuthConfig>('/api/v1/auth/config'),

  getPersonas: (): Promise<UserPersona[]> => apiClient.get<UserPersona[]>('/api/v1/auth/personas'),

  login: async (email: string, password: string): Promise<UserPersona> => {
    const user = await apiClient.post<UserPersona>('/api/v1/auth/login', {
      email: email.trim().toLowerCase(),
      password,
    });
    notifyAuthChanged();
    return user;
  },

  register: async (fullName: string, email: string, password: string): Promise<UserPersona> => {
    const user = await apiClient.post<UserPersona>('/api/v1/auth/register', {
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      password,
    });
    notifyAuthChanged();
    return user;
  },

  logout: async (): Promise<void> => {
    await apiClient.post<unknown>('/api/v1/auth/logout');
    notifyAuthChanged();
  },

  /** Demo mode only; the backend answers 403 otherwise. */
  switchRole: async (role: string): Promise<UserPersona> => {
    const user = await apiClient.post<UserPersona>('/api/v1/auth/switch-role', { role });
    notifyAuthChanged();
    return user;
  },
};
