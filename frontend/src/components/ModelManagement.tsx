import React, { useState, useEffect } from 'react';
import { modelAPI, authAPI } from '../api';
import { Model, User } from '../types';

const ModelManagement: React.FC = () => {
  const [models, setModels] = useState<Model[]>([]);
  const [loading, setLoading] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const [uploadForm, setUploadForm] = useState({
    name: '',
    version: '',
    description: '',
    file: null as File | null,
    predictScript: null as File | null,
    normalizationScale: null as File | null,
  });

  useEffect(() => {
    loadCurrentUser();
    loadModels();
  }, []);

  const loadCurrentUser = async () => {
    try {
      const user = await authAPI.getProfile();
      console.log('Current user loaded:', user);
      setCurrentUser(user);
    } catch (err) {
      console.error('Failed to load current user:', err);
    }
  };

  const loadModels = async () => {
    setLoading(true);
    try {
      const data = await modelAPI.getModels();
      console.log('Models loaded:', data);
      setModels(data);
    } catch (err) {
      console.error('Failed to load models:', err);
    } finally {
      setLoading(false);
    }
  };

  const isOwner = (model: Model) => {
    const result = currentUser && model.owner_id === currentUser.id;
    console.log('isOwner check:', { 
      currentUserId: currentUser?.id, 
      modelOwnerId: model.owner_id, 
      isOwner: result 
    });
    return result;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!file.name.endsWith('.onnx')) {
        setUploadError('只支持ONNX格式的模型文件');
        return;
      }
      setUploadForm((prev) => ({ ...prev, file }));
      setUploadError('');
    }
  };

  const handleScriptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!file.name.endsWith('.py')) {
        setUploadError('预测脚本必须是Python文件(.py)');
        return;
      }
      setUploadForm((prev) => ({ ...prev, predictScript: file }));
      setUploadError('');
    }
  };

  const handleScaleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setUploadForm((prev) => ({ ...prev, normalizationScale: file }));
      setUploadError('');
    }
  };

  const handleUpload = async () => {
    if (!uploadForm.name || !uploadForm.version || !uploadForm.file) {
      setUploadError('请填写完整信息并选择ONNX模型文件');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setUploadError('');

    const formData = new FormData();
    formData.append('name', uploadForm.name);
    formData.append('version', uploadForm.version);
    if (uploadForm.description) {
      formData.append('description', uploadForm.description);
    }
    formData.append('file', uploadForm.file);
    if (uploadForm.predictScript) {
      formData.append('predict_script', uploadForm.predictScript);
    }
    if (uploadForm.normalizationScale) {
      formData.append('normalization_scale', uploadForm.normalizationScale);
    }

    try {
      await modelAPI.uploadModel(formData, (progress) => {
        const percent = Math.round((progress.loaded / progress.total) * 100);
        setUploadProgress(percent);
      });
      setShowUploadModal(false);
      setUploadForm({ name: '', version: '', description: '', file: null, predictScript: null, normalizationScale: null });
      loadModels();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : '上传失败');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('确定要删除这个模型吗？')) {
      return;
    }

    try {
      await modelAPI.deleteModel(id);
      loadModels();
    } catch (err) {
      alert(err instanceof Error ? err.message : '删除失败');
    }
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      pending: 'bg-yellow-100 text-yellow-700',
      validated: 'bg-green-100 text-green-700',
      error: 'bg-red-100 text-red-700',
    };
    const labels = {
      pending: '待验证',
      validated: '已验证',
      error: '错误',
    };
    return (
      <span className={`px-2 py-1 text-xs font-medium rounded-full ${styles[status as keyof typeof styles]}`}>
        {labels[status as keyof typeof labels]}
      </span>
    );
  };

  return (
    <div className="animate-fadeIn">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">模型管理</h2>
          <p className="text-gray-500 mt-1">浏览和上传深度学习模型，所有用户都可以使用这些模型进行预测</p>
        </div>
        <button
          onClick={() => setShowUploadModal(true)}
          className="bg-primary-500 hover:bg-primary-600 text-white font-semibold py-2 px-4 rounded-lg transition flex items-center space-x-2"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          <span>上传模型</span>
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center items-center py-12">
          <svg className="animate-spin h-8 w-8 text-primary-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        </div>
      ) : models.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm p-12 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-600 mb-2">暂无模型</h3>
          <p className="text-gray-400 mb-4">还没有用户上传模型，点击下方按钮上传第一个ONNX模型</p>
          <button
            onClick={() => setShowUploadModal(true)}
            className="bg-primary-500 hover:bg-primary-600 text-white font-semibold py-2 px-6 rounded-lg transition"
          >
            上传模型
          </button>
        </div>
      ) : (
        <div className="grid gap-4">
          {models.map((model) => (
            <div key={model.id} className={`bg-white rounded-xl shadow-sm p-6 hover:shadow-md transition ${
              isOwner(model) ? 'border-l-4 border-primary-500' : 'border-l-4 border-gray-300'
            }`}>
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <div className="flex items-center space-x-3">
                    <h3 className="text-lg font-semibold text-gray-800">{model.name}</h3>
                    <span className="text-sm text-gray-400">v{model.version}</span>
                    {getStatusBadge(model.status)}
                    {isOwner(model) && (
                      <span className="px-2 py-0.5 text-xs bg-blue-100 text-blue-700 rounded-full">我的模型</span>
                    )}
                  </div>
                  {model.description && (
                    <p className="text-gray-500 mt-2">{model.description}</p>
                  )}
                  <div className="flex items-center space-x-6 mt-3 text-sm text-gray-400">
                    <span>创建者: {model.owner_name || '未知'}</span>
                    <span>创建于: {new Date(model.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => handleDelete(model.id)}
                    className={`p-2 rounded-lg transition ${
                      isOwner(model) 
                        ? 'text-red-500 hover:text-red-600 hover:bg-red-50' 
                        : 'text-gray-300 cursor-not-allowed'
                    }`}
                    title={isOwner(model) ? '删除' : '无法删除'}
                    disabled={!isOwner(model)}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showUploadModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-lg mx-4 animate-fadeIn">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-semibold text-gray-800">上传模型</h3>
              <button
                onClick={() => setShowUploadModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">模型名称 *</label>
                <input
                  type="text"
                  value={uploadForm.name}
                  onChange={(e) => setUploadForm((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent transition"
                  placeholder="请输入模型名称"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">版本号 *</label>
                <input
                  type="text"
                  value={uploadForm.version}
                  onChange={(e) => setUploadForm((prev) => ({ ...prev, version: e.target.value }))}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent transition"
                  placeholder="例如: 1.0.0"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">描述</label>
                <textarea
                  value={uploadForm.description}
                  onChange={(e) => setUploadForm((prev) => ({ ...prev, description: e.target.value }))}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent transition"
                  placeholder="请输入模型描述（可选）"
                  rows={3}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">ONNX文件 *</label>
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-primary-400 transition">
                  <input
                    type="file"
                    accept=".onnx"
                    onChange={handleFileChange}
                    className="hidden"
                    id="model-file"
                  />
                  <label htmlFor="model-file" className="cursor-pointer">
                    <svg className="w-12 h-12 text-gray-400 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                    </svg>
                    <p className="text-gray-600">点击或拖拽上传ONNX文件</p>
                    {uploadForm.file && (
                      <p className="text-primary-500 mt-2">已选择: {uploadForm.file.name}</p>
                    )}
                  </label>
                </div>
                <p className="text-xs text-gray-400 mt-1">模型权重文件、预测脚本、归一化尺度文件将作为一组绑定使用</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">预测脚本</label>
                <div className="border-2 border-dashed border-gray-200 rounded-lg p-4 text-center hover:border-primary-400 transition">
                  <input
                    type="file"
                    accept=".py"
                    onChange={handleScriptChange}
                    className="hidden"
                    id="script-file"
                  />
                  <label htmlFor="script-file" className="cursor-pointer">
                    <svg className="w-10 h-10 text-gray-400 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                    </svg>
                    <p className="text-gray-500 text-sm">点击上传Python预测脚本(.py)</p>
                    {uploadForm.predictScript && (
                      <p className="text-primary-500 mt-1 text-sm">已选择: {uploadForm.predictScript.name}</p>
                    )}
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">归一化尺度文件</label>
                <div className="border-2 border-dashed border-gray-200 rounded-lg p-4 text-center hover:border-primary-400 transition">
                  <input
                    type="file"
                    onChange={handleScaleChange}
                    className="hidden"
                    id="scale-file"
                  />
                  <label htmlFor="scale-file" className="cursor-pointer">
                    <svg className="w-10 h-10 text-gray-400 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                    <p className="text-gray-500 text-sm">点击上传尺度文件（JSON/Pickle/NPY等）</p>
                    {uploadForm.normalizationScale && (
                      <p className="text-primary-500 mt-1 text-sm">已选择: {uploadForm.normalizationScale.name}</p>
                    )}
                  </label>
                </div>
              </div>

              {uploadError && (
                <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg text-sm">
                  {uploadError}
                </div>
              )}

              <div className="flex space-x-4">
                <button
                  onClick={() => setShowUploadModal(false)}
                  className="flex-1 px-4 py-3 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition"
                >
                  取消
                </button>
                <button
                  onClick={handleUpload}
                  disabled={uploading}
                  className="flex-1 px-4 py-3 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  {uploading ? (
                    <div className="w-full">
                      <div className="flex items-center justify-between mb-1">
                        <span>上传中... {uploadProgress}%</span>
                      </div>
                      <div className="w-full bg-white/30 rounded-full h-2">
                        <div
                          className="bg-white h-2 rounded-full transition-all duration-300"
                          style={{ width: `${uploadProgress}%` }}
                        ></div>
                      </div>
                    </div>
                  ) : (
                    '上传'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ModelManagement;