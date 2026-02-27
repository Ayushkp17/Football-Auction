const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';

class ApiClient {
    private accessToken: string | null = null;

    setToken(token: string) {
        this.accessToken = token;
        if (typeof window !== 'undefined') {
            localStorage.setItem('accessToken', token);
        }
    }

    getToken(): string | null {
        if (this.accessToken) return this.accessToken;
        if (typeof window !== 'undefined') {
            this.accessToken = localStorage.getItem('accessToken');
        }
        return this.accessToken;
    }

    clearToken() {
        this.accessToken = null;
        if (typeof window !== 'undefined') {
            localStorage.removeItem('accessToken');
        }
    }

    private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
        const token = this.getToken();
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(options.headers as Record<string, string> || {}),
        };

        const res = await fetch(`${API_BASE}${path}`, {
            ...options,
            headers,
            credentials: 'include',
        });

        if (res.status === 401) {
            // Try refresh
            const refreshed = await this.refreshToken();
            if (refreshed) {
                headers.Authorization = `Bearer ${this.accessToken}`;
                const retry = await fetch(`${API_BASE}${path}`, { ...options, headers, credentials: 'include' });
                if (!retry.ok) throw new Error('Request failed after token refresh');
                return retry.json();
            }
            throw new Error('Authentication expired');
        }

        if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            throw new Error(body.error || `Request failed (${res.status})`);
        }

        return res.json();
    }

    private async refreshToken(): Promise<boolean> {
        try {
            const res = await fetch(`${API_BASE}/api/auth/refresh`, {
                method: 'POST',
                credentials: 'include',
            });
            if (!res.ok) return false;
            const data = await res.json();
            this.setToken(data.accessToken);
            return true;
        } catch {
            return false;
        }
    }

    // Auth
    async register(username: string, email: string, password: string) {
        const data = await this.request<{ user: any; accessToken: string }>('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({ username, email, password }),
        });
        this.setToken(data.accessToken);
        return data;
    }

    async login(email: string, password: string) {
        const data = await this.request<{ user: any; accessToken: string }>('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
        });
        this.setToken(data.accessToken);
        return data;
    }

    async getMe() {
        return this.request<{ user: any }>('/api/auth/me');
    }

    async logout() {
        await this.request('/api/auth/logout', { method: 'POST' });
        this.clearToken();
    }

    // Lobbies
    async createLobby(data: { sportType?: string; budget?: number; squadSize?: number; isPublic?: boolean }) {
        return this.request<{ lobby: any }>('/api/lobbies', {
            method: 'POST',
            body: JSON.stringify(data),
        });
    }

    async getLobbies() {
        return this.request<{ lobbies: any[] }>('/api/lobbies');
    }

    async getLobby(id: string) {
        return this.request<{ lobby: any }>(`/api/lobbies/${id}`);
    }

    async joinLobby(code: string) {
        return this.request<{ lobby: any }>(`/api/lobbies/${code}/join`, { method: 'POST' });
    }

    async endLobby(lobbyId: string) {
        return this.request<{ success: boolean }>(`/api/lobbies/${lobbyId}/end`, { method: 'POST' });
    }

    // Auction actions (REST — works through ngrok)
    async startAuction(lobbyId: string) {
        return this.request<{ success: boolean }>(`/api/auction/${lobbyId}/start`, { method: 'POST' });
    }

    async placeBid(lobbyId: string, amount: number) {
        return this.request<{ success: boolean; timerEnd?: number }>(`/api/auction/${lobbyId}/bid`, {
            method: 'POST',
            body: JSON.stringify({ amount }),
        });
    }

    async voteEndAuction(lobbyId: string) {
        return this.request<{ success: boolean; voteCount: number }>(`/api/auction/${lobbyId}/vote-end`, { method: 'POST' });
    }

    async cancelVote(lobbyId: string) {
        return this.request<{ success: boolean; voteCount: number }>(`/api/auction/${lobbyId}/cancel-vote`, { method: 'POST' });
    }

    async voteSkipPlayer(lobbyId: string) {
        return this.request<{ success: boolean; voteCount: number; skipped: boolean }>(`/api/auction/${lobbyId}/vote-skip`, { method: 'POST' });
    }

    async cancelSkipPlayer(lobbyId: string) {
        return this.request<{ success: boolean; voteCount: number }>(`/api/auction/${lobbyId}/cancel-skip`, { method: 'POST' });
    }

    // Results
    async getResults(lobbyId: string) {
        return this.request<{ results: any[]; matchResults?: any }>(`/api/results/${lobbyId}`);
    }
}

export const api = new ApiClient();
