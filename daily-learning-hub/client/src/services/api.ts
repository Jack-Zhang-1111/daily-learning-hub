const API_BASE_URL = 'http://localhost:3001/api';

export interface Source {
  id: string;
  name: string;
  platform: string;
  type: 'local_file' | 'clipboard';
  file_path?: string;
  file_format?: string;
  enabled: boolean;
  tags?: string[];
  status: string;
}

export interface Settings {
  outputDir: string;
  llmApiKey: string;
  llmBaseURL: string;
  llmModel: string;
}

export interface CollectResult {
  conversationId: string;
  messageCount: number;
  startTime: string | null;
  endTime: string | null;
}

export interface GenerateResult {
  fragmentCount: number;
  qaPairCount: number;
  outputPath: string;
  date: string;
}

export interface Stats {
  total: {
    messages: number;
    conversations: number;
    qaPairs: number;
    fragments: number;
  };
  today: {
    messages: number;
    qaPairs: number;
  };
}

class ApiService {
  private async request<T>(endpoint: string, options?: RequestInit): Promise<T> {
    const url = `${API_BASE_URL}${endpoint}`;
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      ...options,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error((errorData as any).error || `HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!(data as any).success) {
      throw new Error((data as any).error || 'Request failed');
    }

    return (data as any).data;
  }

  async getSources(): Promise<Source[]> {
    return this.request<Source[]>('/sources');
  }

  async getSource(id: string): Promise<Source> {
    return this.request<Source>(`/sources/${id}`);
  }

  async createSource(source: Partial<Source>): Promise<Source> {
    return this.request<Source>('/sources', {
      method: 'POST',
      body: JSON.stringify(source),
    });
  }

  async updateSource(id: string, source: Partial<Source>): Promise<Source> {
    return this.request<Source>(`/sources/${id}`, {
      method: 'PUT',
      body: JSON.stringify(source),
    });
  }

  async deleteSource(id: string): Promise<void> {
    await this.request(`/sources/${id}`, {
      method: 'DELETE',
    });
  }

  async collect(sourceId: string, since?: string, until?: string): Promise<CollectResult> {
    return this.request<CollectResult>('/collect', {
      method: 'POST',
      body: JSON.stringify({ sourceId, since, until }),
    });
  }

  async getCollectHistory(): Promise<any[]> {
    return this.request<any[]>('/collect/history');
  }

  async getConversationMessages(conversationId: string): Promise<any[]> {
    return this.request<any[]>(`/collect/conversations/${conversationId}/messages`);
  }

  async generate(conversationId?: string, date?: string): Promise<GenerateResult> {
    return this.request<GenerateResult>('/generate', {
      method: 'POST',
      body: JSON.stringify({ conversationId, date }),
    });
  }

  async getQAPairs(date?: string): Promise<any[]> {
    const params = date ? `?date=${date}` : '';
    return this.request<any[]>(`/generate/qa-pairs${params}`);
  }

  async getStats(): Promise<Stats> {
    return this.request<Stats>('/generate/stats');
  }

  async getSettings(): Promise<Settings> {
    return this.request<Settings>('/settings');
  }

  async updateSettings(settings: Partial<Settings>): Promise<Settings> {
    return this.request<Settings>('/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  }

  async testLLM(apiKey: string, baseURL?: string, model?: string): Promise<any> {
    return this.request<any>('/settings/test-llm', {
      method: 'POST',
      body: JSON.stringify({ apiKey, baseURL, model }),
    });
  }

  async getLogs(date?: string, maxLines?: number): Promise<{ lines: string[]; date: string; available: boolean; total: number }> {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    if (maxLines) params.set('maxLines', String(maxLines));
    return this.request(`/logs?${params}`);
  }

  async getLogDates(): Promise<string[]> {
    const result = await this.request<{ dates: string[] }>('/logs/dates');
    return result.dates;
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.request('/health');
      return true;
    } catch {
      return false;
    }
  }
}

export const api = new ApiService();
