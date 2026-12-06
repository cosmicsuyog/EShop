import axios from 'axios';

export const adminApi = axios.create({ baseURL: process.env.NEXT_PUBLIC_SERVER_URI ?? 'http://localhost:8000', withCredentials: true, headers: { 'Content-Type': 'application/json' } });
export const getErrorMessage = (error: unknown) => axios.isAxiosError(error) && typeof error.response?.data?.message === 'string' ? error.response.data.message : 'Request failed. Please try again.';
