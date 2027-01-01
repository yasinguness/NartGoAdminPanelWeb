import axios from 'axios';
import { getValidToken } from './tokenStorage';
import { handleUnauthorized } from './authEvents';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://api.nartgo.net/api/v1';

export const api = axios.create({
    baseURL: BASE_URL,
    headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    },
    withCredentials: !import.meta.env.DEV,
});

// Request interceptor — geçerli token'ı ekle (tek kaynak: tokenStorage)
api.interceptors.request.use(
    (config) => {
        const token = getValidToken();
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

/** Sunucudan metin gelmediğinde ekrana düşen açıklama; axios'un İngilizce metni ("Request failed ...") gösterilmez. */
const plainMessage = (status?: number): string => {
    if (!status) return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip yeniden deneyin.';
    if (status === 401) return 'Oturumunuz sona ermiş. Yeniden giriş yapın.';
    if (status === 403) return 'Bu işlem için yetkiniz yok.';
    if (status === 404) return 'Kayıt bulunamadı.';
    if (status === 413) return 'Dosya çok büyük.';
    if (status === 429) return 'Kısa sürede çok fazla istek gönderildi. Biraz bekleyip yeniden deneyin.';
    if (status === 502 || status === 503 || status === 504) return 'Bu bölümün sunucusu şu an yanıt vermiyor. Biraz sonra yeniden deneyin.';
    return `İşlem tamamlanamadı (kod ${status}).`;
};

/** Sunucuda bir şey değiştiren her başarılı istekten sonra çağrılır (menü rozetleri bununla tazelenir). */
const changeListeners = new Set<() => void>();
export const onServerChange = (listener: () => void) => {
    changeListeners.add(listener);
    return () => { changeListeners.delete(listener); };
};

// Response interceptor — 401'i tek-merkezden ele al
api.interceptors.response.use(
    (response) => {
        if (!/^get$/i.test(response.config.method ?? 'get') && !/\/(login|refresh-token)\b/.test(response.config.url ?? '')) changeListeners.forEach((notify) => notify());
        return response;
    },
    (error) => {
        const status = error.response?.status;
        const skipAuthRedirect = (error.config as any)?.skipAuthRedirect === true;

        if (status === 401 && !skipAuthRedirect) {
            handleUnauthorized(error.response?.data?.code === 'TOKEN_STALE');
        } else if ((status === 401 || status === 403) && import.meta.env.DEV) {
            // eslint-disable-next-line no-console
            console.warn(
                `[API ${status}] ${error.config?.method?.toUpperCase()} ${error.config?.url} — yetki reddedildi${skipAuthRedirect ? ' (skipAuthRedirect)' : ''}.`
            );
        }
        if (error?.isAxiosError && error.code !== 'ERR_CANCELED') error.message = plainMessage(status);
        return Promise.reject(error);
    }
);

// Auth endpoints (kısa yol). Login'de 401 = hatalı şifre → global redirect tetikleme.
export const auth = {
    login: (email: string, password: string) =>
        api.post('/auth/login', { email, password }, { skipAuthRedirect: true } as any),
    logout: () => api.post('/auth/logout'),
};

export default {
    auth,
};
