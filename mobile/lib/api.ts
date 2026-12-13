import { getIdToken } from './auth';

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:8000';

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  mongodb: string;
}

export interface UserSettings {
  schema_version?: number;
  appearance: 'system' | 'light' | 'dark';
  accent_preset?: 'indigo' | 'violet' | 'teal' | 'blue' | 'emerald' | 'rose';
  font_size?: 'small' | 'medium' | 'large' | 'xlarge';
  density?: 'comfortable' | 'compact';
  default_view?: 'tile' | 'list';
  chat_width?: 'standard' | 'wide';
  reduce_motion?: boolean;

  notifications: boolean;
  reminder_time?: string;
  reminder_days?: string[];
  cards_due_alerts?: boolean;
  job_finished_alerts?: boolean;
  quiet_hours_start?: string;
  quiet_hours_end?: string;

  voice: string;
  voice_speed?: number;
  auto_read?: boolean;
  mic_language?: string;
  talk_mode?: 'tap' | 'hold';
  stt_engine?: 'whisper' | 'device';

  default_chat_mode?: 'normal' | 'step_by_step' | 'quiz_me' | 'feynman';
  answer_style?: 'concise' | 'detailed';
  explanation_level?: 'school' | 'college' | 'expert';
  exam_marks?: 2 | 5 | 10;
  response_language?: string;
  custom_instructions?: string;
  flashcard_daily_limit?: number;
  default_quiz_length?: number;
  default_quiz_difficulty?: 'easy' | 'medium' | 'hard';

  local_only: boolean;
  privacy_accepted: boolean;
  tools: Record<string, string>;
  failover_order?: string[];
}

export interface DeskStorageStat {
  desk_id: string;
  title: string;
  emoji: string;
  files_bytes: number;
  audio_bytes: number;
  source_count: number;
  studio_count: number;
  message_count: number;
}

export interface StorageUsage {
  bytes_used: number;
  desk_count: number;
  source_count: number;
  studio_count: number;
  message_count: number;
  desks?: DeskStorageStat[];
}

export interface UserProfile {
  id: string;
  firebase_uid: string;
  name: string;
  email: string;
  age: number | null;
  college: string;
  course: string;
  year_semester?: string;
  language?: string;
  avatar_data_url?: string;
  settings: UserSettings;
  created_at: string;
}

export interface Desk {
  id: string;
  user_id: string;
  title: string;
  description: string;
  emoji: string;
  category: string;
  color: string;
  embed_key: string;
  source_count: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface Source {
  id: string;
  desk_id: string;
  user_id: string;
  type: 'file' | 'link';
  name: string;
  url: string;
  mime: string;
  size: number;
  file_hash: string;
  storage_key: string;
  status: string;
  pages: number;
  error: string;
  version: number;
  included?: boolean;
  created_at: string;
}

export interface StageRecord {
  name: string;
  status: string;
  started: string | null;
  ended: string | null;
}

export interface Job {
  id: string;
  user_id: string;
  desk_id: string;
  source_id: string;
  kind: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  stage: string;
  progress: number;
  stages: StageRecord[];
  attempts: number;
  last_error: string;
  result_ref: string;
  created_at: string;
  updated_at: string;
}

export interface SourceUploadResponse {
  source: Source;
  job_id: string;
}

export interface OutlineTopic {
  id: string;
  title: string;
  page_start: number;
  page_end: number;
}

export interface OutlineChapter {
  id: string;
  title: string;
  page_start: number;
  page_end: number;
  source_id: string;
  topics: OutlineTopic[];
}

export interface OutlineResponse {
  desk_id: string;
  tree: OutlineChapter[];
  edited: boolean;
}

export interface Citation {
  index: number;
  chunk_id: string;
  source_id: string;
  source_name: string;
  page: number;
  chapter: string;
  excerpt: string;
}

export interface ChatMessage {
  id: string;
  desk_id: string;
  user_id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: Citation[];
  provider_used: string;
  archived: boolean;
  created_at: string;
}

export interface ChatSyncResponse {
  user_message: ChatMessage;
  assistant_message: ChatMessage;
}

export interface ToolOption {
  id: string;
  label: string;
  mode: 'online' | 'offline';
}

export interface ToolsCatalogResponse {
  selected: Record<string, string>;
  failover_order?: string[];
  active_models?: Record<string, string>;
  stages: Record<string, ToolOption[]>;
}

export interface ProviderHealth {
  id: string;
  label: string;
  stage: string;
  mode: 'online' | 'offline';
  healthy: boolean;
  detail: string;
}

export interface StudioScope {
  chapter_id: string;
  topic_id: string;
  label: string;
}

export interface FlashCardItem {
  front: string;
  back: string;
  source_page: number;
  repetitions: number;
  interval: number;
  ease: number;
}

export interface QuizQuestionItem {
  question: string;
  options: string[];
  answer_index: number;
  explanation: string;
  source_page: number;
  difficulty: string;
  topic: string;
}

export interface StudioItem {
  id: string;
  desk_id: string;
  user_id: string;
  tool: string;
  scope: StudioScope;
  content: Record<string, unknown>;
  attempts: Array<{ score: number; total: number; weak_topics: string[]; saved_at?: string }>;
  audio_key: string;
  source_set_hash: string;
  model: string;
  stale: boolean;
  status: 'generating' | 'ready' | 'failed';
  error: string;
  created_at: string;
}

export interface StudioGenerateResponse {
  item: StudioItem;
  job_id: string;
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getIdToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(text || `Request failed (${response.status})`);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>('/health');
}

export function verifyAuth(): Promise<UserProfile> {
  return apiFetch<UserProfile>('/auth/verify', { method: 'POST' });
}

export function fetchMe(): Promise<UserProfile> {
  return apiFetch<UserProfile>('/me');
}

export function updateMe(
  payload: Partial<
    Pick<
      UserProfile,
      'name' | 'age' | 'college' | 'course' | 'year_semester' | 'language' | 'avatar_data_url'
    >
  >,
): Promise<UserProfile> {
  return apiFetch<UserProfile>('/me', { method: 'PATCH', body: JSON.stringify(payload) });
}

export function revokeAllSessions(): Promise<{ revoked: boolean; detail: string }> {
  return apiFetch<{ revoked: boolean; detail: string }>('/me/revoke-sessions', {
    method: 'POST',
  });
}

export function fetchSettings(): Promise<UserSettings> {
  return apiFetch<UserSettings>('/settings');
}

export function updateSettings(payload: Partial<UserSettings>): Promise<UserSettings> {
  return apiFetch<UserSettings>('/settings', { method: 'PATCH', body: JSON.stringify(payload) });
}

export function fetchDesks(q = '', archived = false, category = ''): Promise<Desk[]> {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (category.trim()) params.set('category', category.trim());
  if (archived) params.set('archived', 'true');
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return apiFetch<Desk[]>(`/desks${suffix}`);
}

export function createDesk(payload: {
  title: string;
  description?: string;
  emoji?: string;
  category?: string;
  color?: string;
}): Promise<Desk> {
  return apiFetch<Desk>('/desks', { method: 'POST', body: JSON.stringify(payload) });
}

export function getDesk(id: string): Promise<Desk> {
  return apiFetch<Desk>(`/desks/${id}`);
}

export function updateDesk(
  id: string,
  payload: Partial<Pick<Desk, 'title' | 'description' | 'emoji' | 'category' | 'color' | 'archived'>>,
): Promise<Desk> {
  return apiFetch<Desk>(`/desks/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
}

export function deleteDesk(id: string): Promise<void> {
  return apiFetch<void>(`/desks/${id}`, { method: 'DELETE' });
}

export function fetchSources(deskId: string): Promise<Source[]> {
  return apiFetch<Source[]>(`/desks/${deskId}/sources`);
}

export async function uploadSourceFile(
  deskId: string,
  file: { uri?: string; name: string; type?: string; webFile?: File },
): Promise<SourceUploadResponse> {
  const token = await getIdToken();
  const mime = file.type || 'application/octet-stream';

  // F1: Use presigned S3/R2 upload URL when deployed, otherwise fall back to multipart upload.
  try {
    const signed = await apiFetch<{ storage_key: string; upload_url: string | null }>(
      `/desks/${deskId}/sources/upload-url`,
      {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, mime }),
      },
    );
    if (signed.upload_url) {
      const bodyPayload = file.webFile ?? (file.uri ? await (await fetch(file.uri)).blob() : null);
      if (bodyPayload) {
        const putRes = await fetch(signed.upload_url, {
          method: 'PUT',
          headers: { 'Content-Type': mime },
          body: bodyPayload,
        });
        if (!putRes.ok) {
          throw new Error(`Direct storage upload failed (${putRes.status})`);
        }
        return apiFetch<SourceUploadResponse>(`/desks/${deskId}/sources/confirm-upload`, {
          method: 'POST',
          body: JSON.stringify({
            storage_key: signed.storage_key,
            filename: file.name,
            mime,
          }),
        });
      }
    }
  } catch (err) {
    // Only fall back to multipart if upload-url isn't active; rethrow direct PUT failures.
    if (String((err as Error)?.message || '').includes('Direct storage upload')) {
      throw err;
    }
  }

  const form = new FormData();
  if (file.webFile) {
    form.append('file', file.webFile, file.name);
    const headers = new Headers();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    const response = await fetch(`${API_URL}/desks/${deskId}/sources/file`, {
      method: 'POST',
      headers,
      body: form,
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(text || `Upload failed (${response.status})`);
    }
    return (await response.json()) as SourceUploadResponse;
  }

  form.append('file', {
    uri: file.uri,
    name: file.name,
    type: mime,
  } as unknown as Blob);

  return new Promise<SourceUploadResponse>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}/desks/${deskId}/sources/file`);
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as SourceUploadResponse);
        } catch {
          reject(new Error('Invalid upload response'));
        }
      } else {
        reject(new Error(xhr.responseText || `Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during file upload'));
    xhr.send(form);
  });
}

export function addSourceLink(deskId: string, url: string, name?: string): Promise<SourceUploadResponse> {
  return apiFetch<SourceUploadResponse>(`/desks/${deskId}/sources/link`, {
    method: 'POST',
    body: JSON.stringify({ url, name: name || '' }),
  });
}

export function updateSource(
  sourceId: string,
  payload: { name?: string; included?: boolean },
): Promise<Source> {
  return apiFetch<Source>(`/sources/${sourceId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteSource(sourceId: string): Promise<void> {
  return apiFetch<void>(`/sources/${sourceId}`, { method: 'DELETE' });
}

export function fetchDeskJobs(deskId: string, activeOnly = false): Promise<Job[]> {
  const suffix = activeOnly ? '?active=true' : '';
  return apiFetch<Job[]>(`/desks/${deskId}/jobs${suffix}`);
}

export function retryJob(jobId: string): Promise<Job> {
  return apiFetch<Job>(`/jobs/${jobId}/retry`, { method: 'POST' });
}

export function fetchOutline(deskId: string): Promise<OutlineResponse> {
  return apiFetch<OutlineResponse>(`/desks/${deskId}/outline`);
}

export function fetchMessages(deskId: string, archived = false): Promise<ChatMessage[]> {
  const suffix = archived ? '?archived=true' : '';
  return apiFetch<ChatMessage[]>(`/desks/${deskId}/messages${suffix}`);
}

export function fetchArchivedMessages(): Promise<ChatMessage[]> {
  return apiFetch<ChatMessage[]>('/messages/archived');
}

export function archiveMessage(messageId: string): Promise<ChatMessage> {
  return apiFetch<ChatMessage>(`/messages/${messageId}/archive`, { method: 'POST' });
}

export function restoreMessage(messageId: string): Promise<ChatMessage> {
  return apiFetch<ChatMessage>(`/messages/${messageId}/restore`, { method: 'POST' });
}

export function restoreAllMessages(): Promise<{ restored: number }> {
  return apiFetch<{ restored: number }>('/messages/restore-all', { method: 'POST' });
}

export function deleteMessage(messageId: string): Promise<void> {
  return apiFetch<void>(`/messages/${messageId}`, { method: 'DELETE' });
}

export type ChatMode = 'normal' | 'step_by_step' | 'quiz_me' | 'feynman';

export interface SourcePageResponse {
  source_id: string;
  source_name: string;
  source_type: string;
  mime: string;
  page: number;
  total_pages: number;
  chapter: string;
  full_text: string;
  tables: string[];
  formulas: string[];
  has_preview_image: boolean;
}

export function sendChatSync(
  deskId: string,
  payload: { message: string; chapter_id?: string; topic_id?: string; mode?: ChatMode },
): Promise<ChatSyncResponse> {
  return apiFetch<ChatSyncResponse>(`/desks/${deskId}/chat`, {
    method: 'POST',
    body: JSON.stringify({ ...payload, stream: false }),
  });
}

export function fetchSourcePage(sourceId: string, pageNum: number): Promise<SourcePageResponse> {
  return apiFetch<SourcePageResponse>(`/sources/${sourceId}/page/${pageNum}`);
}

export async function fetchSourcePageImageDataUrl(sourceId: string, pageNum: number): Promise<string> {
  const token = await getIdToken();
  const headers = new Headers();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(`${API_URL}/sources/${sourceId}/page/${pageNum}/image`, { headers });
  if (!response.ok) {
    throw new Error(`Preview image unavailable (${response.status})`);
  }
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to decode preview image'));
    reader.readAsDataURL(blob);
  });
}

export function fetchToolsCatalog(): Promise<ToolsCatalogResponse> {
  return apiFetch<ToolsCatalogResponse>('/settings/tools');
}

export function testProviderHealth(provider: string): Promise<ProviderHealth> {
  return apiFetch<ProviderHealth>('/settings/tools/test', {
    method: 'POST',
    body: JSON.stringify({ provider }),
  });
}

export function reembedDesk(deskId: string, mode: 'online' | 'offline'): Promise<Job> {
  return apiFetch<Job>(`/desks/${deskId}/reembed`, {
    method: 'POST',
    body: JSON.stringify({ mode }),
  });
}

export function updateOutline(deskId: string, tree: OutlineChapter[]): Promise<OutlineResponse> {
  return apiFetch<OutlineResponse>(`/desks/${deskId}/outline`, {
    method: 'PATCH',
    body: JSON.stringify({ tree }),
  });
}

export function fetchStudioItems(deskId: string): Promise<StudioItem[]> {
  return apiFetch<StudioItem[]>(`/desks/${deskId}/studio`);
}

export function generateStudioTool(
  deskId: string,
  tool: string,
  payload: { chapter_id?: string; topic_id?: string; label?: string; count?: number },
): Promise<StudioGenerateResponse> {
  return apiFetch<StudioGenerateResponse>(`/desks/${deskId}/studio/${tool}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function regenerateStudioItem(itemId: string): Promise<StudioGenerateResponse> {
  return apiFetch<StudioGenerateResponse>(`/studio/${itemId}/regenerate`, {
    method: 'POST',
  });
}

export function deleteStudioItem(itemId: string): Promise<void> {
  return apiFetch<void>(`/studio/${itemId}`, { method: 'DELETE' });
}

export function saveStudioProgress(
  itemId: string,
  payload: {
    cards?: FlashCardItem[];
    quiz_attempt?: { score: number; total: number; weak_topics: string[] };
  },
): Promise<StudioItem> {
  return apiFetch<StudioItem>(`/studio/${itemId}/progress`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function transcribeAudioBlob(blob: Blob, mime = 'audio/webm'): Promise<string> {
  const token = await getIdToken();
  const headers = new Headers();
  headers.set('Content-Type', mime);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${API_URL}/stt`, {
    method: 'POST',
    headers,
    body: blob,
  });
  if (!res.ok) throw new Error(`STT failed (${res.status})`);
  const data = (await res.json()) as { text?: string };
  return data.text || '';
}

export function fetchStorageUsage(): Promise<StorageUsage> {
  return apiFetch<StorageUsage>('/storage/usage');
}

export function exportMyData(): Promise<Record<string, unknown>> {
  return apiFetch<Record<string, unknown>>('/me/export');
}

export function deleteHistory(deskId?: string): Promise<{ deleted_messages: number }> {
  const suffix = deskId ? `?desk_id=${encodeURIComponent(deskId)}` : '';
  return apiFetch<{ deleted_messages: number }>(`/history${suffix}`, { method: 'DELETE' });
}

export function deleteMyData(): Promise<{ deleted: boolean; desks_removed: number }> {
  return apiFetch<{ deleted: boolean; desks_removed: number }>('/me/data', { method: 'DELETE' });
}
