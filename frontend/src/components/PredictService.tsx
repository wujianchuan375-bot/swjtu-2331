import React, { useState, useEffect } from 'react';
import { modelAPI, predictAPI } from '../api';
import { Model, PredictTask, UserPredictSummary } from '../types';
import TimeSeriesChart from './TimeSeriesChart';

const basename = (p: string) => {
  const n = p.replace(/\\/g, '/').split('/').filter(Boolean).pop();
  return n || p;
};

const isImageFile = (filename: string) => {
  const ext = basename(filename).split('.').pop()?.toLowerCase();
  return ['jpg', 'jpeg', 'png'].includes(ext || '');
};

const isClassificationOutput = (output: { [key: string]: number[] } | null) => {
  if (!output) return false;
  const firstKey = Object.keys(output)[0];
  if (!firstKey) return false;
  const values = output[firstKey];
  return Array.isArray(values) && values.length <= 10;
};

const isTimeSeriesOutput = (output: { [key: string]: number[] } | null) => {
  if (!output) return false;
  const firstKey = Object.keys(output)[0];
  if (!firstKey) return false;
  const values = output[firstKey];
  return Array.isArray(values) && values.length > 10;
};

const getTopLabels = (output: { [key: string]: number[] | number | { [key: string]: number } }, topN: number = 3) => {
  const result: { label: string; confidence: number }[] = [];
  
  if (output.label_probs && typeof output.label_probs === 'object') {
    Object.entries(output.label_probs).forEach(([label, prob]) => {
      if (typeof prob === 'number' && isFinite(prob) && prob >= 0) {
        result.push({
          label,
          confidence: prob,
        });
      }
    });
    result.sort((a, b) => b.confidence - a.confidence);
    return result.slice(0, topN);
  }
  
  if (output.probabilities && Array.isArray(output.probabilities)) {
    const probabilities = output.probabilities
      .map((v, i) => ({ index: i, value: typeof v === 'number' && isFinite(v) ? v : 0 }))
      .filter(item => item.value >= 0);
    probabilities.sort((a, b) => b.value - a.value);
    probabilities.slice(0, topN).forEach((item) => {
      const label = output.labels && output.labels[item.index] ? output.labels[item.index] : `类别 ${item.index}`;
      result.push({
        label,
        confidence: item.value,
      });
    });
  } else {
    Object.entries(output).forEach(([key, values]) => {
      if (Array.isArray(values)) {
        const indexedValues = values
          .map((v, i) => ({ index: i, value: typeof v === 'number' && isFinite(v) ? v : 0 }))
          .filter(item => item.value >= 0);
        indexedValues.sort((a, b) => b.value - a.value);
        const topValues = indexedValues.slice(0, topN);
        topValues.forEach((item) => {
          const label = output.labels && output.labels[item.index] ? output.labels[item.index] : `类别 ${item.index}`;
          result.push({
            label,
            confidence: item.value,
          });
        });
      }
    });
    const sorted = result.sort((a, b) => b.confidence - a.confidence).slice(0, topN);
    const total = sorted.reduce((sum, item) => sum + item.confidence, 0);
    if (total > 0) {
      return sorted.map(item => ({ ...item, confidence: item.confidence / total }));
    }
    return sorted;
  }
  
  return result;
};

const formatDateTime = (dateStr: string) => {
  try {
    const date = new Date(dateStr);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return dateStr;
  }
};

const PredictService: React.FC = () => {
  const currentUserId = localStorage.getItem('user_id') || '';
  const currentUserName = localStorage.getItem('user_name') || '';

  const [models, setModels] = useState<Model[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [inputFile, setInputFile] = useState<File | null>(null);
  const [tasks, setTasks] = useState<PredictTask[]>([]);
  const [predicting, setPredicting] = useState(false);
  const [predictError, setPredictError] = useState('');
  const [selectedTask, setSelectedTask] = useState<PredictTask | null>(null);
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null);
  const [taskDetailLoading, setTaskDetailLoading] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'summary' | 'user_tasks'>('summary');
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [selectedUserName, setSelectedUserName] = useState<string>('');
  const [userSummaries, setUserSummaries] = useState<UserPredictSummary[]>([]);

  useEffect(() => {
    const loadModelsAndSummary = async () => {
      await modelAPI.getModels()
        .then((data) => {
          const validatedModels = data.filter((m) => m.status === 'validated');
          setModels(validatedModels);
          if (validatedModels.length > 0 && !selectedModel) {
            setSelectedModel(validatedModels[0].id);
          }
        })
        .catch((err) => {
          console.error('Failed to load models:', err);
        });

      await loadUsersSummary();
    };

    loadModelsAndSummary();
  }, [selectedModel]);

  useEffect(() => {
    if (selectedTask && isImageFile(selectedTask.input_data_path)) {
      const filename = basename(selectedTask.input_data_path);
      fetch(`/api/data/${filename}`)
        .then(res => {
          if (res.ok) {
            return res.blob();
          }
          throw new Error('Failed to fetch image');
        })
        .then(blob => {
          const url = URL.createObjectURL(blob);
          setImagePreview(url);
        })
        .catch(() => {
          setImagePreview(null);
        });
    } else {
      setImagePreview(null);
    }
  }, [selectedTask]);

  const loadUsersSummary = async () => {
    try {
      const data = await predictAPI.getUsersSummary();
      setUserSummaries(data);
    } catch (err) {
      console.error('Failed to load users summary:', err);
    }
  };

  const navigateToUserTasks = async (userId: string, userName: string) => {
    setSelectedUserId(userId);
    setSelectedUserName(userName);
    setViewMode('user_tasks');
    setSelectedTask(null);
    setHighlightedTaskId(null);
    try {
      const data = await predictAPI.getTasks(0, 100, userId);
      setTasks(data);
    } catch (err) {
      console.error('Failed to load user tasks:', err);
    }
  };

  const navigateToSummary = () => {
    setViewMode('summary');
    setSelectedUserId('');
    setSelectedUserName('');
    setSelectedTask(null);
    setHighlightedTaskId(null);
    setTasks([]);
    loadUsersSummary();
  };

  const navigateToMyTasks = async () => {
    await navigateToUserTasks(currentUserId, currentUserName);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (!['csv', 'jpg', 'jpeg', 'png', 'json', 'txt'].includes(ext || '')) {
        setPredictError('支持 CSV、图片（jpg/jpeg/png）、JSON、TXT 等（具体由预测脚本解析）');
        return;
      }
      setInputFile(file);
      setPredictError('');
    }
  };

  const handlePredict = async () => {
    if (!selectedModel || !inputFile) {
      setPredictError('请选择模型和输入文件');
      return;
    }

    setPredicting(true);
    setPredictError('');

    const formData = new FormData();
    formData.append('model_id', selectedModel);
    formData.append('file', inputFile);

    try {
      await predictAPI.createTask(formData);
      setInputFile(null);
      if (viewMode === 'user_tasks') {
        navigateToUserTasks(selectedUserId, selectedUserName);
      }
      loadUsersSummary();
    } catch (err) {
      setPredictError(err instanceof Error ? err.message : '预测失败');
    } finally {
      setPredicting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      queued: 'bg-blue-100 text-blue-700',
      processing: 'bg-yellow-100 text-yellow-700',
      completed: 'bg-green-100 text-green-700',
      failed: 'bg-red-100 text-red-700',
    };
    const labels: Record<string, string> = {
      queued: '排队中',
      processing: '处理中',
      completed: '已完成',
      failed: '失败',
    };
    return (
      <span className={`px-2 py-1 text-xs font-medium rounded-full ${styles[status] || ''}`}>
        {labels[status] || status}
      </span>
    );
  };

  const getFileIcon = (filename: string) => {
    const ext = basename(filename).split('.').pop()?.toLowerCase();
    if (ext === 'csv') return '📊';
    if (['jpg', 'jpeg', 'png'].includes(ext || '')) return '🖼️';
    if (ext === 'json') return '📋';
    if (ext === 'txt') return '📝';
    return '📄';
  };

  const selectTask = async (task: PredictTask) => {
    setHighlightedTaskId(task.task_id);
    setTaskDetailLoading(true);
    setSelectedTask(null);
    try {
      const detail = await predictAPI.getTask(task.task_id);
      setSelectedTask(detail);
    } catch (err) {
      console.error('加载任务详情失败:', err);
      setSelectedTask(task);
    } finally {
      setTaskDetailLoading(false);
    }
  };

  const handleDeleteTask = async (taskId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm('确定要删除这条预测记录吗？')) {
      return;
    }

    try {
      await predictAPI.deleteTask(taskId);
      navigateToUserTasks(selectedUserId, selectedUserName);
      if (selectedTask?.task_id === taskId) {
        setSelectedTask(null);
        setHighlightedTaskId(null);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : '删除失败');
    }
  };

  const handleDeleteAllTasks = async () => {
    if (!window.confirm('确定要删除该用户的所有预测记录吗？此操作不可撤销！')) {
      return;
    }

    try {
      await predictAPI.deleteAllTasks();
      navigateToUserTasks(selectedUserId, selectedUserName);
      setSelectedTask(null);
      setHighlightedTaskId(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : '删除失败');
    }
  };

  const handleExportTasks = async (userId?: string) => {
    try {
      await predictAPI.exportTasks(userId);
    } catch (err) {
      alert(err instanceof Error ? err.message : '导出失败');
    }
  };

  const renderUserSummaryCards = () => (
    <div className="space-y-3 max-h-[500px] overflow-y-auto">
      {userSummaries.length === 0 ? (
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
            </svg>
          </div>
          <p className="text-gray-500">暂无用户预测记录</p>
        </div>
      ) : (
        userSummaries.map((summary) => (
          <div
            key={summary.user_id}
            onClick={() => navigateToUserTasks(summary.user_id, summary.user_name)}
            className={`p-4 rounded-lg border cursor-pointer transition hover:shadow-md ${
              summary.user_id === currentUserId
                ? 'border-primary-300 bg-primary-50 hover:border-primary-400'
                : 'border-gray-200 hover:border-gray-300 bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold text-white ${
                  summary.user_id === currentUserId
                    ? 'bg-primary-500'
                    : 'bg-gradient-to-br from-blue-400 to-purple-500'
                }`}>
                  {summary.user_name.charAt(0)}
                </div>
                <div>
                  <p className="font-medium text-gray-800 flex items-center space-x-2">
                    <span>{summary.user_name}</span>
                    {summary.user_id === currentUserId && (
                      <span className="text-xs bg-primary-100 text-primary-600 px-1.5 py-0.5 rounded">我</span>
                    )}
                  </p>
                  <p className="text-sm text-gray-400">{summary.user_email}</p>
                </div>
              </div>
              <div className="flex items-center space-x-3">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleExportTasks(summary.user_id);
                  }}
                  className="text-sm text-green-500 hover:text-green-600 hover:bg-green-50 px-2.5 py-1 rounded-lg transition"
                  title="导出该用户数据"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="mt-3 flex items-center space-x-4 text-xs text-gray-500">
              <span className="flex items-center space-x-1">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                <span>{summary.task_count} 条记录</span>
              </span>
              {summary.last_predict_time && (
                <span className="flex items-center space-x-1">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span>最后: {formatDateTime(summary.last_predict_time)}</span>
                </span>
              )}
            </div>
            <div className="mt-2 flex justify-end">
              <span className="text-xs text-primary-500 hover:text-primary-600 transition flex items-center space-x-1">
                <span>查看详情</span>
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </span>
            </div>
          </div>
        ))
      )}
    </div>
  );

  const renderTaskList = () => (
    <div className="space-y-3 max-h-80 overflow-y-auto">
      {tasks.map((task) => (
        <div
          key={task.task_id}
          onClick={() => void selectTask(task)}
          className={`p-4 rounded-lg border cursor-pointer transition ${
            selectedTask?.task_id === task.task_id || highlightedTaskId === task.task_id
              ? 'border-primary-500 bg-primary-50'
              : 'border-gray-200 hover:border-gray-300'
          }`}
        >
          <div className="flex justify-between items-start">
            <div className="flex items-center space-x-3">
              <span className="text-xl">{getFileIcon(task.input_data_path)}</span>
              <div>
                <p className="font-medium text-gray-800 truncate max-w-xs">
                  {basename(task.input_data_path)}
                </p>
                <p className="text-sm text-gray-400">{task.model_name}</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              {getStatusBadge(task.status)}
              {task.user_id === currentUserId && (
                <button
                  onClick={(e) => void handleDeleteTask(task.task_id, e)}
                  className="text-gray-400 hover:text-red-500 p-1 hover:bg-red-50 rounded transition"
                  title="删除"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              )}
            </div>
          </div>
          <div className="mt-2 text-xs text-gray-400">
            {formatDateTime(task.created_at)}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="animate-fadeIn grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div>
        <div className="bg-white rounded-xl shadow-sm p-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-6">执行预测</h3>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">选择模型 *</label>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent transition"
              >
                <option value="">请选择模型</option>
                {models.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name} (v{model.version}) - {model.owner_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">输入文件 *</label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-primary-400 transition">
                <input
                  type="file"
                  accept=".csv,.jpg,.jpeg,.png,.json,.txt"
                  onChange={handleFileChange}
                  className="hidden"
                  id="input-file"
                />
                <label htmlFor="input-file" className="cursor-pointer">
                  <svg className="w-12 h-12 text-gray-400 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                  <p className="text-gray-600">点击或拖拽上传文件</p>
                  <p className="text-sm text-gray-400 mt-1">常见格式：CSV、图片、JSON、TXT（以脚本为准）</p>
                  {inputFile && (
                    <p className="text-primary-500 mt-2">已选择: {inputFile.name}</p>
                  )}
                </label>
              </div>
            </div>

            {predictError && (
              <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg text-sm">
                {predictError}
              </div>
            )}

            <button
              onClick={handlePredict}
              disabled={predicting}
              className="w-full bg-primary-500 hover:bg-primary-600 text-white font-semibold py-3 px-4 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
            >
              {predicting ? (
                <>
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  预测中...
                </>
              ) : (
                <>
                  <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                  执行预测
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <div>
        <div className="bg-white rounded-xl shadow-sm p-6">
          {viewMode === 'summary' ? (
            <>
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-semibold text-gray-800">预测历史</h3>
                <div className="flex space-x-3">
                  <button
                    onClick={() => handleExportTasks()}
                    className="text-sm text-green-500 hover:text-green-600 hover:bg-green-50 px-3 py-1.5 rounded-lg transition flex items-center space-x-1"
                    title="导出全部用户的预测历史"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <span>导出全部</span>
                  </button>
                  {currentUserId && (
                    <button
                      onClick={navigateToMyTasks}
                      className="text-sm text-primary-500 hover:text-primary-600 hover:bg-primary-50 px-3 py-1.5 rounded-lg transition flex items-center space-x-1"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                      </svg>
                      <span>我的预测</span>
                    </button>
                  )}
                </div>
              </div>
              <p className="text-sm text-gray-400 mb-4">点击用户卡片查看该用户的预测历史详情</p>
              {renderUserSummaryCards()}
            </>
          ) : (
            <>
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center space-x-3">
                  <button
                    onClick={navigateToSummary}
                    className="text-gray-400 hover:text-gray-600 p-1 hover:bg-gray-100 rounded transition"
                    title="返回总览"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-800">{selectedUserName} 的预测历史</h3>
                    <p className="text-xs text-gray-400">{tasks.length} 条记录</p>
                  </div>
                </div>
                <div className="flex space-x-3">
                  <button
                    onClick={() => handleExportTasks(selectedUserId)}
                    className="text-sm text-green-500 hover:text-green-600 hover:bg-green-50 px-3 py-1.5 rounded-lg transition flex items-center space-x-1"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <span>导出</span>
                  </button>
                  {selectedUserId === currentUserId && tasks.length > 0 && (
                    <button
                      onClick={handleDeleteAllTasks}
                      className="text-sm text-red-500 hover:text-red-600 hover:bg-red-50 px-3 py-1.5 rounded-lg transition"
                    >
                      删除全部
                    </button>
                  )}
                </div>
              </div>

              {tasks.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                    </svg>
                  </div>
                  <p className="text-gray-500">暂无预测记录</p>
                </div>
              ) : (
                renderTaskList()
              )}
            </>
          )}
        </div>

        {(highlightedTaskId || selectedTask) && taskDetailLoading && (
          <div className="bg-white rounded-xl shadow-sm p-6 mt-6 text-center text-gray-500 text-sm">加载详情中…</div>
        )}

        {selectedTask && !taskDetailLoading && (
          <div className="bg-white rounded-xl shadow-sm p-6 mt-6">
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-semibold text-gray-800">任务详情</h4>
              <button
                onClick={() => {
                  setSelectedTask(null);
                  setHighlightedTaskId(null);
                  setImagePreview(null);
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-gray-500 text-sm">任务ID</span>
                  <p className="font-mono text-sm text-gray-700 mt-1">
                    {tasks.findIndex(t => t.task_id === selectedTask.task_id) + 1}
                  </p>
                </div>
                <div>
                  <span className="text-gray-500 text-sm">模型名称</span>
                  <p className="text-gray-700 mt-1">{selectedTask.model_name}</p>
                </div>
                <div>
                  <span className="text-gray-500 text-sm">输入文件</span>
                  <p className="text-gray-700 mt-1">{basename(selectedTask.input_data_path)}</p>
                </div>
                <div>
                  <span className="text-gray-500 text-sm">状态</span>
                  <p className="mt-1">{getStatusBadge(selectedTask.status)}</p>
                </div>
                {selectedTask.user_name && (
                  <div>
                    <span className="text-gray-500 text-sm">所属用户</span>
                    <p className="text-gray-700 mt-1">{selectedTask.user_name}</p>
                  </div>
                )}
                <div>
                  <span className="text-gray-500 text-sm">创建时间</span>
                  <p className="text-gray-700 mt-1">{new Date(selectedTask.created_at).toLocaleString()}</p>
                </div>
                {selectedTask.completed_at && (
                  <div>
                    <span className="text-gray-500 text-sm">完成时间</span>
                    <p className="text-gray-700 mt-1">{new Date(selectedTask.completed_at).toLocaleString()}</p>
                  </div>
                )}
              </div>

              {selectedTask.error_message && (
                <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg text-sm">
                  <span className="font-medium">错误信息:</span> {selectedTask.error_message}
                </div>
              )}

              {selectedTask.status === 'completed' && selectedTask.output && (
                <>
                  {isImageFile(selectedTask.input_data_path) && imagePreview && (
                    <div className="mt-4">
                      <span className="text-gray-500 block mb-2">输入图片</span>
                      <div className="border border-gray-200 rounded-lg p-2 inline-block">
                        <img
                          src={imagePreview}
                          alt="Input"
                          className="max-w-xs max-h-48 object-contain rounded"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            target.style.display = 'none';
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {isClassificationOutput(selectedTask.output) && (
                    <div className="mt-4">
                      <div className="bg-gradient-to-r from-blue-500 to-purple-600 rounded-xl p-6 text-white mb-4">
                        <span className="text-blue-100 text-sm">最终结论</span>
                        <div className="flex items-center justify-between mt-2">
                          <div>
                            <p className="text-2xl font-bold">{getTopLabels(selectedTask.output)[0]?.label || '未知'}</p>
                            <p className="text-blue-100 text-sm mt-1">
                              置信度: {(getTopLabels(selectedTask.output)[0]?.confidence * 100 || 0).toFixed(1)}%
                            </p>
                          </div>
                          <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center">
                            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                          </div>
                        </div>
                      </div>
                      
                      <span className="text-gray-500 block mb-2">分类详情</span>
                      <div className="space-y-2">
                        {getTopLabels(selectedTask.output).map((item, index) => (
                          <div key={index} className={`flex items-center justify-between rounded-lg px-4 py-2 ${
                            index === 0 ? 'bg-blue-50 border border-blue-200' : 'bg-gray-50'
                          }`}>
                            <span className={`font-medium ${index === 0 ? 'text-blue-700' : 'text-gray-700'}`}>
                              {index === 0 && <span className="mr-2">🥇</span>}{item.label}
                            </span>
                            <div className="flex items-center space-x-3">
                              <div className={`w-32 h-2 rounded-full ${index === 0 ? 'bg-blue-200' : 'bg-gray-200'}`}>
                                <div
                                  className={`h-2 rounded-full transition-all ${index === 0 ? 'bg-blue-500' : 'bg-primary-500'}`}
                                  style={{ width: `${(item.confidence * 100).toFixed(0)}%` }}
                                ></div>
                              </div>
                              <span className={`text-sm w-16 text-right ${index === 0 ? 'text-blue-600 font-semibold' : 'text-gray-600'}`}>
                                {(item.confidence * 100).toFixed(1)}%
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {isTimeSeriesOutput(selectedTask.output) && (
                    <div className="mt-4">
                      <span className="text-gray-500 block mb-2">时序数据曲线</span>
                      <TimeSeriesChart data={selectedTask.output} width={500} height={250} />
                    </div>
                  )}

                  {!isClassificationOutput(selectedTask.output) && !isTimeSeriesOutput(selectedTask.output) && (
                    <div className="mt-4">
                      <span className="text-gray-500 block mb-2">预测输出（JSON）</span>
                      <pre className="bg-gray-900 text-green-400 text-xs p-4 rounded-lg overflow-x-auto max-h-60 overflow-y-auto whitespace-pre-wrap break-words">
                        {JSON.stringify(selectedTask.output, null, 2)}
                      </pre>
                    </div>
                  )}
                </>
              )}

              {selectedTask.status === 'completed' && !selectedTask.output && !selectedTask.error_message && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-lg text-sm">
                  已完成，但无法读取输出文件（可能已被删除或格式非 JSON）
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PredictService;