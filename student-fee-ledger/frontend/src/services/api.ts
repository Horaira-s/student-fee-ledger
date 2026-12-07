
const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:8080/api'
).replace(/\/+$/, '');

export async function request<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const endpoint = `${API_BASE_URL}/${path.replace(/^\/+/, '')}`;

  let response: Response;

  try {
    response = await fetch(endpoint, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error('Could not reach the server. Check your connection and try again.');
    }

    throw error;
  }

  const contentType = response.headers.get('content-type') || '';

  let data: any = null;

  if (response.status !== 204) {
    if (contentType.includes('json')) {
      data = await response.json().catch(() => null);
    } else {
      data = await response.text();
    }
  }

  if (!response.ok) {
    const serverMessage =
      typeof data === 'object' && data !== null
        ? data.error || data.detail || data.title
        : null;
    const validationMessages =
      typeof data === 'object' && data !== null && data.errors
        ? Object.values(data.errors).flat().join(' ')
        : '';
    const plainText =
      typeof data === 'string' && data.trim() && !/^\s*</.test(data)
        ? data
        : '';
    const fallback =
      response.status >= 500
        ? 'The server could not complete this request. Please try again.'
        : `The request could not be completed (HTTP ${response.status}).`;

    throw new Error(serverMessage || validationMessages || plainText || fallback);
  }

  return data as T;
}

export const money = (amount: number) =>
  new Intl.NumberFormat('en-BD', {
    style: 'currency',
    currency: 'BDT',
    maximumFractionDigits: 0,
  }).format(amount || 0);

export function dhakaDateTimeLocal(value: Date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(value);
  const get = (type: string) => parts.find((part) => part.type === type)?.value;

  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

export function dhakaDate(value: Date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const get = (type: string) => parts.find((part) => part.type === type)?.value;

  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function dhakaDateTimeToIso(value: string): string | null {
  if (!value) return null;

  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) {
    throw new Error('Enter a valid date and time in Bangladesh time.');
  }

  return `${match[1]}T${match[2]}:${match[3] ?? '00'}+06:00`;
}

export const dateTime = (value: string | null | undefined) => {
  if (!value) return 'Not recorded';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date/time unavailable';

  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
};
