import { User, Model, PredictTask, LoginRequest, RegisterRequest, TokenResponse, UserPredictSummary } from '../types';

const API_BASE_URL = '/api';

const getToken = () => localStorage.getItem('access_token');

const request = async <T>(
  url: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  body?: BodyInit,
  isFormData: boolean = false
): Promise<T> => {
  const headers: HeadersInit = {};
  const token = getToken();
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  if (!isFormData && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  
  const response = await fetch(`${API_BASE_URL}${url}`, {
    method,
    headers,
    body,
  });
  
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
    let errorMessage = 'Request failed';
    if (error.detail) {
      if (Array.isArray(error.detail)) {
        errorMessage = error.detail.map((e: any) => e.msg || e.detail || 'Unknown error').join(', ');
      } else if (typeof error.detail === 'string') {
        errorMessage = error.detail;
      }
    }
    throw new Error(errorMessage);
  }
  
  if (response.status === 204) {
    return {} as T;
  }
  
  return response.json();
};

export const authAPI = {
  login: async (data: LoginRequest): Promise<TokenResponse> => {
    return request('/auth/login', 'POST', JSON.stringify(data));
  },
  
  register: async (data: RegisterRequest): Promise<User> => {
    return request('/auth/register', 'POST', JSON.stringify(data));
  },
  
  getProfile: async (): Promise<User> => {
    return request('/auth/me');
  },
  
  changePassword: async (currentPassword: string, newPassword: string): Promise<{ message: string }> => {
    return request('/auth/change-password', 'POST', JSON.stringify({ current_password: currentPassword, new_password: newPassword }));
  },
  
  deleteAccount: async (password: string): Promise<void> => {
    return request('/auth/delete-account', 'DELETE', JSON.stringify({ password }));
  },
  
  logout: () => {
    localStorage.removeItem('access_token');
  },
};

export const modelAPI = {
  getModels: async (skip: number = 0, limit: number = 10): Promise<Model[]> => {
    return request(`/models/?skip=${skip}&limit=${limit}`);
  },
  
  getModel: async (id: string): Promise<Model> => {
    return request(`/models/${id}`);
  },
  
  uploadModel: async (data: FormData, onProgress?: (progress: { loaded: number; total: number }) => void): Promise<Model> => {
    const token = getToken();
    const headers: HeadersInit = {};
    
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress({
            loaded: event.loaded,
            total: event.total
          });
        }
      });
      
      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const response = JSON.parse(xhr.responseText);
            resolve(response);
          } catch (e) {
            reject(new Error('Invalid response'));
          }
        } else {
          try {
            const error = JSON.parse(xhr.responseText);
            let errorMessage = 'Upload failed';
            if (error.detail) {
              if (Array.isArray(error.detail)) {
                errorMessage = error.detail.map((e: any) => e.msg || e.detail || 'Unknown error').join(', ');
              } else if (typeof error.detail === 'string') {
                errorMessage = error.detail;
              }
            }
            reject(new Error(errorMessage));
          } catch {
            reject(new Error('Upload failed'));
          }
        }
      });
      
      xhr.addEventListener('error', () => {
        reject(new Error('Network error'));
      });
      
      xhr.addEventListener('timeout', () => {
        reject(new Error('Upload timeout'));
      });
      
      xhr.open('POST', `${API_BASE_URL}/models/`);
      
      Object.entries(headers).forEach(([key, value]) => {
        xhr.setRequestHeader(key, value);
      });
      
      xhr.timeout = 300000;
      
      xhr.send(data);
    });
  },
  
  deleteModel: async (id: string): Promise<void> => {
    return request(`/models/${id}`, 'DELETE');
  },
};

export interface Project {
  id: string;
  name: string;
  description: string;
  file_size: string;
  downloads: number;
  created_at: string;
  owner_name: string;
}

export const projectAPI = {
  uploadProject: async (name: string, description: string, file: File, onProgress?: (progress: { loaded: number; total: number }) => void): Promise<Project> => {
    const token = getToken();
    const headers: HeadersInit = {};
    
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    
    const data = new FormData();
    data.append('name', name);
    data.append('description', description);
    data.append('file', file);
    
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress({
            loaded: event.loaded,
            total: event.total
          });
        }
      });
      
      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const response = JSON.parse(xhr.responseText);
            resolve(response);
          } catch (e) {
            reject(new Error('Invalid response'));
          }
        } else {
          try {
            const error = JSON.parse(xhr.responseText);
            let errorMessage = 'Upload failed';
            if (error.detail) {
              if (Array.isArray(error.detail)) {
                errorMessage = error.detail.map((e: any) => e.msg || e.detail || 'Unknown error').join(', ');
              } else if (typeof error.detail === 'string') {
                errorMessage = error.detail;
              }
            }
            reject(new Error(errorMessage));
          } catch (e) {
            reject(new Error('Upload failed'));
          }
        }
      });
      
      xhr.addEventListener('error', () => {
        reject(new Error('Network error'));
      });
      
      xhr.addEventListener('timeout', () => {
        reject(new Error('Upload timeout'));
      });
      
      xhr.open('POST', `${API_BASE_URL}/projects/`);
      
      Object.entries(headers).forEach(([key, value]) => {
        xhr.setRequestHeader(key, value);
      });
      
      xhr.timeout = 300000;
      
      xhr.send(data);
    });
  },
  
  getProjects: async (skip: number = 0, limit: number = 20): Promise<Project[]> => {
    return request(`/projects/?skip=${skip}&limit=${limit}`);
  },
  
  downloadProject: async (id: string, onProgress?: (progress: number) => void): Promise<void> => {
    const token = getToken();
    
    const response = await fetch(`${API_BASE_URL}/projects/download/${id}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    
    if (!response.ok) {
      throw new Error('Download failed');
    }
    
    const contentLength = response.headers.get('content-length');
    const total = contentLength ? parseInt(contentLength, 10) : 0;
    let loaded = 0;
    
    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.length;
        if (total > 0 && onProgress) {
          onProgress(Math.round((loaded / total) * 100));
        }
      }
    }
    
    const blob = new Blob(chunks);
    const contentDisposition = response.headers.get('Content-Disposition');
    let filename = 'project.zip';
    if (contentDisposition) {
      const match = contentDisposition.match(/filename=(.+)/);
      if (match) {
        filename = match[1].replace(/['"]/g, '');
      }
    }
    
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  },
  
  deleteProject: async (id: string): Promise<void> => {
    return request(`/projects/${id}`, 'DELETE');
  },
};

export const predictAPI = {
  createTask: async (data: FormData): Promise<{ task_id: string; status: string; created_at: string }> => {
    return request('/predict/', 'POST', data, true);
  },
  
  getTask: async (id: string): Promise<PredictTask> => {
    return request(`/predict/${id}`);
  },
  
  getTasks: async (skip: number = 0, limit: number = 20, userId?: string): Promise<PredictTask[]> => {
    let url = `/predict/?skip=${skip}&limit=${limit}`;
    if (userId) {
      url += `&user_id=${userId}`;
    }
    return request(url);
  },

  getUsersSummary: async (): Promise<UserPredictSummary[]> => {
    return request('/predict/users/summary');
  },
  
  deleteTask: async (id: string): Promise<void> => {
    return request(`/predict/${id}`, 'DELETE');
  },
  
  deleteAllTasks: async (): Promise<void> => {
    return request('/predict/', 'DELETE');
  },
  
  exportTasks: async (userId?: string): Promise<void> => {
    const token = getToken();
    let url = `${API_BASE_URL}/predict/export`;
    if (userId) {
      url += `?user_id=${userId}`;
    }
    const response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    
    if (!response.ok) {
      throw new Error('Export failed');
    }
    
    const blob = await response.blob();
    const contentDisposition = response.headers.get('Content-Disposition');
    let filename = 'predict_history.json';
    if (contentDisposition) {
      const match = contentDisposition.match(/filename=(.+)/);
      if (match) {
        filename = match[1].replace(/['"]/g, '');
      }
    }
    
    const urlObj = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = urlObj;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(urlObj);
  },
};

export const isAuthenticated = (): boolean => {
  return !!getToken();
};