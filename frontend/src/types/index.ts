export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  created_at: string;
}

export interface Model {
  id: string;
  name: string;
  description: string | null;
  version: string;
  status: 'pending' | 'validated' | 'error';
  owner_id: string;
  owner_name: string | null;
  created_at: string;
}

export interface PredictTask {
  task_id: string;
  model_id: string;
  model_name: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  input_data_path: string;
  output_data_path: string | null;
  output: { [key: string]: number[] } | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
  user_id: string;
  user_name: string;
}

export interface UserPredictSummary {
  user_id: string;
  user_name: string;
  user_email: string;
  task_count: number;
  last_predict_time: string | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  name: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
}

export interface ModelUploadRequest {
  name: string;
  version: string;
  description?: string;
  file: File;
}

export interface PredictRequest {
  model_id: string;
  file: File;
}

export interface PredictResponse {
  task_id: string;
  status: string;
  created_at: string;
}