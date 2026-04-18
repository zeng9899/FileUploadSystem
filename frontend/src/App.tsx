import { useState, useEffect, useRef, useCallback } from 'react';
import {
  LayoutDashboard,
  Settings,
  CloudUpload,
  FileArchive,
  Trash2,
  X,
  Menu,
  ChevronRight,
  LogIn,
  Loader2,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Download,
  Lock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// ── 配置 ──────────────────────────────────────────────────
const API_BASE = 'http://localhost:8001/api';
const SUBMISSION_CLOSE_AT = new Date('2026-04-25T08:00:00');

// ── 类型 ──────────────────────────────────────────────────
interface MemberInfo {
  member_id: number;
  name: string;
  class_name: string;
  phone: string;
  role: string;
}

interface TeamInfo {
  team_id: number;
  username: string;
  team_name: string;
  track_name: string;
  register_time: string;
  info_confirmed_at: string | null;
  final_submitted_at: string | null;
  submission_deadline: string;
  is_submission_closed: boolean;
  members: MemberInfo[];
  submissions: SubmissionInfo[];
}

interface SubmissionInfo {
  submission_id: number;
  file_name: string;
  stored_name: string;
  file_size: number;
  upload_time: string;
}

interface UploadingFile {
  id: string;
  displayName: string;
  fileSize: number;
  progress: number;
  status: 'pending' | 'uploading' | 'complete' | 'failed';
  file?: File;
  error?: string;
  submission_id?: number;
  stored_name?: string;
  upload_time?: string;
}

// ── API 工具函数 ──────────────────────────────────────────
function getToken(): string | null {
  return localStorage.getItem('token');
}

function setToken(token: string) {
  localStorage.setItem('token', token);
}

function clearToken() {
  localStorage.removeItem('token');
}

async function apiLogin(username: string, password: string): Promise<string> {
  const res = await fetch(`${API_BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: '登录失败' }));
    throw new Error(err.detail || '登录失败');
  }
  const data = await res.json();
  return data.access_token;
}

async function apiGetTeamInfo(token: string): Promise<TeamInfo> {
  const res = await fetch(`${API_BASE}/team/info`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    clearToken();
    throw new Error('登录已过期，请重新登录');
  }
  if (!res.ok) throw new Error('获取队伍信息失败');
  return res.json();
}

async function apiConfirmInfo(token: string): Promise<TeamInfo> {
  const res = await fetch(`${API_BASE}/team/confirm-info`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: '确认信息失败' }));
    throw new Error(err.detail || '确认信息失败');
  }
  return res.json();
}

function apiUploadFile(
  token: string,
  file: File,
  onProgress: (pct: number) => void,
): { promise: Promise<any>; abort: () => void } {
  const xhr = new XMLHttpRequest();
  const formData = new FormData();
  formData.append('files', file);

  const promise = new Promise<any>((resolve, reject) => {
    xhr.open('POST', `${API_BASE}/upload`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText));
      } else {
        try {
          const err = JSON.parse(xhr.responseText);
          reject(new Error(err.detail || `上传失败 (${xhr.status})`));
        } catch {
          reject(new Error(`上传失败 (${xhr.status})`));
        }
      }
    };
    xhr.onerror = () => reject(new Error('网络错误'));
    xhr.send(formData);
  });

  return { promise, abort: () => xhr.abort() };
}

async function apiDeleteSubmission(token: string, submissionId: number): Promise<void> {
  const res = await fetch(`${API_BASE}/upload/${submissionId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: '删除文件失败' }));
    throw new Error(err.detail || '删除文件失败');
  }
}

async function apiFinalizeSubmission(token: string): Promise<{ detail: string; final_submitted_at: string }> {
  const res = await fetch(`${API_BASE}/upload/finalize`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: '最终提交失败' }));
    throw new Error(err.detail || '最终提交失败');
  }
  return res.json();
}

async function apiDownloadSubmission(token: string, submissionId: number, filename: string): Promise<void> {
  const res = await fetch(`${API_BASE}/upload/${submissionId}/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: '下载失败' }));
    throw new Error(err.detail || '下载失败');
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function mapSubmissionToFile(submission: SubmissionInfo): UploadingFile {
  return {
    id: `server-${submission.submission_id}`,
    displayName: submission.file_name,
    fileSize: submission.file_size,
    progress: 100,
    status: 'complete',
    submission_id: submission.submission_id,
    stored_name: submission.stored_name,
    upload_time: submission.upload_time,
  };
}

function formatCountdown(target: Date, nowMs: number): string {
  const diff = target.getTime() - nowMs;
  if (diff <= 0) return '作品提交通道已关闭';

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${days}天 ${hours}小时 ${minutes}分钟 ${seconds}秒`;
}

// ── 侧边栏组件 ───────────────────────────────────────────
const SidebarItem = ({ icon: Icon, label, active = false }: { icon: any; label: string; active?: boolean }) => (
  <button
    className={`flex items-center gap-3 px-4 py-2.5 w-full transition-all duration-200 rounded-xl font-medium text-sm ${
      active
        ? 'bg-blue-600/10 text-blue-700 shadow-[0_0_1px_rgba(37,99,235,0.4)]'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`}
  >
    <Icon size={18} />
    <span>{label}</span>
  </button>
);

// ── 登录页 ───────────────────────────────────────────────
function LoginPage({ onLogin }: { onLogin: (token: string) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const token = await apiLogin(username, password);
      setToken(token);
      onLogin(token);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8f9ff] p-4">
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-3xl shadow-xl border border-slate-100 p-10 w-full max-w-md"
      >
        <div className="flex items-center gap-3 mb-8">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center text-white font-bold text-xl shadow-lg ring-4 ring-blue-50">
            U
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">韩国崇实大学"创新"杯</h1>
            <p className="text-xs text-slate-400">人工智能软件竞赛 · 作品提交系统</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">
              用户名（手机号）
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none text-sm transition-all"
              placeholder="请输入手机号"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none text-sm transition-all"
              placeholder="请输入初始密码"
              required
            />
          </div>

          {error && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-center gap-2 text-red-600 text-sm bg-red-50 px-4 py-3 rounded-xl"
            >
              <AlertCircle size={16} />
              {error}
            </motion.div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-md shadow-blue-100 active:scale-[0.98]"
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : <LogIn size={18} />}
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}

// ── 主面板 ───────────────────────────────────────────────
function Dashboard({ token, onLogout }: { token: string; onLogout: () => void }) {
  const [teamInfo, setTeamInfo] = useState<TeamInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  // 文件上传状态
  const [uploadFiles, setUploadFiles] = useState<UploadingFile[]>([]);
  const [uploadMsg, setUploadMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshTeamInfo = useCallback(async () => {
    const info = await apiGetTeamInfo(token);
    setTeamInfo(info);
    setUploadFiles(info.submissions.map(mapSubmissionToFile));
    return info;
  }, [token]);

  // 加载队伍信息
  useEffect(() => {
    (async () => {
      try {
        await refreshTeamInfo();
      } catch (err: any) {
        setError(err.message);
        if (err.message.includes('过期')) onLogout();
      } finally {
        setLoading(false);
      }
    })();
  }, [onLogout, refreshTeamInfo]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const infoConfirmed = Boolean(teamInfo?.info_confirmed_at);
  const finalSubmitted = Boolean(teamInfo?.final_submitted_at);
  const submissionClosed = Boolean(teamInfo?.is_submission_closed) || nowMs >= SUBMISSION_CLOSE_AT.getTime();
  const canEditUploads = infoConfirmed && !finalSubmitted && !submissionClosed;
  const isAnyUploading = uploadFiles.some((f) => f.status === 'uploading');
  const hasFailedUpload = uploadFiles.some((f) => f.status === 'failed');
  const uploadedCount = uploadFiles.filter((f) => f.status === 'complete' && f.submission_id).length;

  const startDraftUpload = useCallback(
    (localFile: File) => {
      const uploadId = `local-${Date.now()}-${Math.random()}`;
      const nextFile: UploadingFile = {
        id: uploadId,
        displayName: localFile.name,
        fileSize: localFile.size,
        progress: 0,
        status: 'uploading',
        file: localFile,
      };

      setUploadFiles((prev) => [nextFile, ...prev]);

      const { promise } = apiUploadFile(token, localFile, (pct) => {
        setUploadFiles((prev) => prev.map((f) => (f.id === uploadId ? { ...f, progress: pct } : f)));
      });

      promise
        .then((result) => {
          const uploaded = result.uploaded?.[0];
          setUploadFiles((prev) =>
            prev.map((f) =>
              f.id === uploadId
                ? {
                    ...f,
                    status: 'complete',
                    progress: 100,
                    submission_id: uploaded?.submission_id,
                    stored_name: uploaded?.stored_name,
                    upload_time: new Date().toLocaleString('zh-CN', { hour12: false }),
                  }
                : f,
            ),
          );
        })
        .catch((err: any) => {
          setUploadFiles((prev) => prev.map((f) => (f.id === uploadId ? { ...f, status: 'failed', error: err.message } : f)));
          setUploadMsg({ type: 'err', text: err.message || `"${localFile.name}" 上传失败` });
        });
    },
    [token],
  );

  // 文件选择（立即草稿上传，但尚未最终提交）
  const handleFileSelect = useCallback((fileList: FileList | null) => {
    if (!fileList || !canEditUploads) return;
    const ALLOWED_EXT = ['.zip', '.rar', '.7z'];
    const MAX_SIZE = 1 * 1024 * 1024 * 1024;

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
      if (!ALLOWED_EXT.includes(ext)) {
        setUploadMsg({ type: 'err', text: `"${file.name}" 类型不支持，仅允许 .zip .rar .7z` });
        continue;
      }
      if (file.size > MAX_SIZE) {
        setUploadMsg({ type: 'err', text: `"${file.name}" 超过 1GB 限制` });
        continue;
      }
      startDraftUpload(file);
    }
  }, [canEditUploads, startDraftUpload]);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      handleFileSelect(e.dataTransfer.files);
    },
    [handleFileSelect],
  );

  const removeFile = (id: string) => setUploadFiles((prev) => prev.filter((f) => f.id !== id));

  const handleConfirmInfo = async () => {
    if (infoConfirmed || submissionClosed) return;
    try {
      const info = await apiConfirmInfo(token);
      setTeamInfo(info);
      setUploadMsg({ type: 'ok', text: '报名信息已确认，可以开始上传作品。' });
      document.getElementById('upload-section')?.scrollIntoView({ behavior: 'smooth' });
    } catch (err: any) {
      setUploadMsg({ type: 'err', text: err.message });
    }
  };

  const handleDeleteFile = async (id: string, submissionId?: number) => {
    if (!canEditUploads) return;

    if (!submissionId) {
      removeFile(id);
      return;
    }

    try {
      await apiDeleteSubmission(token, submissionId);
      removeFile(id);
      setUploadMsg({ type: 'ok', text: '文件已删除。' });
    } catch (err: any) {
      setUploadMsg({ type: 'err', text: err.message });
    }
  };

  const handleDownloadFile = async (submissionId?: number, storedName?: string) => {
    if (!submissionId) return;
    try {
      await apiDownloadSubmission(token, submissionId, storedName || 'submission.zip');
    } catch (err: any) {
      setUploadMsg({ type: 'err', text: err.message });
    }
  };

  const handleFinalSubmit = async () => {
    if (!canEditUploads || isAnyUploading || hasFailedUpload || uploadedCount === 0) return;

    setFinalizing(true);
    setUploadMsg(null);
    try {
      const result = await apiFinalizeSubmission(token);
      await refreshTeamInfo();
      setUploadMsg({ type: 'ok', text: result.detail });
    } catch (err: any) {
      setUploadMsg({ type: 'err', text: err.message });
    } finally {
      setFinalizing(false);
    }
  };

  const fmtSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  const countdownText = formatCountdown(SUBMISSION_CLOSE_AT, nowMs);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#f8f9ff]">
        <Loader2 className="animate-spin text-blue-600" size={40} />
      </div>
    );
  }

  if (error && !teamInfo) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#f8f9ff]">
        <div className="text-center">
          <AlertCircle className="mx-auto mb-4 text-red-500" size={48} />
          <p className="text-red-600 font-bold">{error}</p>
          <button onClick={onLogout} className="mt-4 px-6 py-2 bg-blue-600 text-white rounded-xl text-sm font-bold">
            重新登录
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-[#f8f9ff] font-sans selection:bg-blue-100">
      {/* Sidebar - Desktop */}
      <aside className="hidden lg:flex flex-col w-72 bg-white border-r border-slate-200 h-full p-6 shadow-sm z-20">
        <div className="mb-10">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center text-white font-bold text-xl shadow-lg ring-4 ring-blue-50">
              U
            </div>
            <div>
              <h1 className="text-[15px] font-bold leading-tight text-slate-900 font-sans">
                韩国崇实大学"创新"杯<br /> 人工智能软件竞赛
              </h1>
              <p className="text-[11px] text-slate-400 font-medium tracking-wide mt-1 uppercase">Academic Year 2024</p>
            </div>
          </div>

        </div>

        <nav className="flex-1 space-y-1.5 overflow-y-auto pr-1">
          <SidebarItem icon={LayoutDashboard} label="概览" active />
        </nav>

        <div className="mt-auto pt-6 border-t border-slate-100 space-y-1.5">
          <SidebarItem icon={Settings} label="设置" />
          <button
            onClick={onLogout}
            className="flex items-center gap-3 px-4 py-2.5 w-full transition-all duration-200 rounded-xl font-medium text-sm text-red-500 hover:bg-red-50"
          >
            <LogOut size={18} />
            <span>退出登录</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Top bar - Mobile Only */}
        <header className="lg:hidden flex items-center justify-between px-6 h-16 bg-white border-b border-slate-200 flex-shrink-0 z-10">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold text-sm">U</div>
            <span className="font-bold text-sm">Soongsil AI Competition</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-slate-700 truncate max-w-[140px]">{teamInfo?.team_name}</span>
            <button
              onClick={onLogout}
              className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
              title="退出登录"
            >
              <LogOut size={20} />
            </button>
          </div>
        </header>

        {/* Dynamic Content Scroll Area */}
        <div className="flex-1 overflow-y-auto p-6 lg:p-10">
          <div className="max-w-7xl mx-auto flex flex-col gap-8 h-full">
            {/* Page Header */}
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex-shrink-0">
              <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight lg:text-4xl">作品提交概览</h2>
              <p className="text-slate-500 mt-2 font-medium">请核对您的报名信息并提交参赛作品。</p>
              <div className={`mt-4 rounded-2xl border px-5 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 ${submissionClosed ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'}`}>
                <div>
                  <p className={`text-sm font-black ${submissionClosed ? 'text-red-700' : 'text-amber-700'}`}>
                    {submissionClosed ? '作品提交通道已关闭' : '作品提交倒计时'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">截止时间：2026-04-25 08:00</p>
                </div>
                <div className={`text-lg font-black tracking-wide ${submissionClosed ? 'text-red-700' : 'text-amber-700'}`}>{countdownText}</div>
              </div>
            </motion.div>

            {/* Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 flex-1">
              {/* Left Column - Information */}
              <div className="lg:col-span-7 flex flex-col gap-6">
                {/* Registration Info Card */}
                <motion.section
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 }}
                  className="bg-white rounded-3xl p-8 shadow-[0_2px_15px_-3px_rgba(0,0,0,0.04),0_4px_6px_-2px_rgba(0,0,0,0.02)] border border-slate-100 relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 p-8 opacity-[0.03] pointer-events-none">
                    <LayoutDashboard size={120} />
                  </div>
                  <h3 className="text-sm font-black text-blue-600 uppercase tracking-widest mb-6 flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-600"></div>
                    报名档案
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                    <div>
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">队伍名称</p>
                      <p className="text-lg font-bold text-slate-900">{teamInfo?.team_name}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">报名赛道</p>
                      <p className="text-lg font-bold text-slate-900">{teamInfo?.track_name}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">报名时间</p>
                      <p className="text-lg font-bold text-slate-900">{teamInfo?.register_time}</p>
                    </div>
                  </div>
                </motion.section>

                {/* Team Members Card */}
                <motion.section
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2 }}
                  className="bg-[#ebf2ff]/60 rounded-3xl p-8 border border-blue-100 shadow-sm flex-1 min-h-0 flex flex-col"
                >
                  <h3 className="text-sm font-black text-blue-600 uppercase tracking-widest mb-6 flex items-center gap-2 flex-shrink-0">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-600"></div>
                    参赛队员
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-widest border-b border-blue-100">
                          <th className="pb-4 font-bold">姓名</th>
                          <th className="pb-4 font-bold">班级/部门</th>
                          <th className="pb-4 font-bold">联系方式</th>
                          <th className="pb-4 font-bold">系统角色</th>
                        </tr>
                      </thead>
                      <tbody className="text-slate-700">
                        {teamInfo?.members.map((m, idx) => (
                          <tr
                            key={m.member_id}
                            className={`group hover:bg-white/40 transition-colors ${idx > 0 ? 'border-t border-blue-50' : ''}`}
                          >
                            <td className="py-5 font-bold text-slate-900">{m.name}</td>
                            <td className="py-5 text-sm">{m.class_name}</td>
                            <td className="py-5 text-sm">{m.phone}</td>
                            <td className="py-5">
                              {m.role === '队长' ? (
                                <span className="inline-flex items-center px-3 py-1 rounded-full text-[10px] font-black bg-blue-100 text-blue-700 uppercase tracking-wider">
                                  队长
                                </span>
                              ) : (
                                <span className="text-sm font-medium">队员</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </motion.section>

                {/* Info Footer Callout */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6"
                >
                  <p className="text-sm text-slate-600 leading-relaxed font-medium">
                    请核对以上报名信息与成员信息。为确保公平，选手不可自行修改信息。
                  </p>
                  <div className="flex gap-3 w-full md:w-auto shrink-0">
                    <button
                      onClick={() => setShowContactModal(true)}
                      disabled={finalSubmitted}
                      className="flex-1 md:flex-none px-6 py-2.5 rounded-xl text-slate-600 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-bold text-sm"
                    >
                      信息有误
                    </button>
                    <button
                      onClick={handleConfirmInfo}
                      disabled={infoConfirmed || submissionClosed}
                      className={`flex-1 md:flex-none px-6 py-2.5 rounded-xl font-bold text-sm shadow-md shadow-blue-100 transition-colors ${
                        infoConfirmed
                          ? 'bg-green-600 text-white cursor-default'
                          : submissionClosed
                            ? 'bg-slate-300 text-white cursor-not-allowed'
                            : 'bg-blue-600 text-white hover:bg-blue-700'
                      }`}
                    >
                      {infoConfirmed ? '✓ 已确认' : '确认无误，去上传作品'}
                    </button>
                  </div>
                  {infoConfirmed && (
                    <div className="w-full md:w-auto text-xs font-bold text-green-700 bg-green-50 border border-green-200 px-3 py-2 rounded-xl">
                      信息已确认：{teamInfo?.info_confirmed_at}
                    </div>
                  )}
                </motion.div>
              </div>

              {/* Right Column - Upload */}
              <div id="upload-section" className="lg:col-span-5 flex flex-col gap-6">
                <motion.div
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 }}
                  className={`bg-white rounded-3xl p-8 border border-slate-100 shadow-sm flex flex-col h-full overflow-hidden relative ${
                    !canEditUploads ? 'select-none' : ''
                  }`}
                >
                  {/* 未确认信息时的遮罩 */}
                  {!infoConfirmed && !submissionClosed && !finalSubmitted && (
                    <div className="absolute inset-0 bg-white/70 backdrop-blur-[2px] z-10 rounded-3xl flex items-center justify-center">
                      <div className="text-center px-8">
                        <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                          <CloudUpload className="text-slate-300" size={32} />
                        </div>
                        <p className="text-slate-500 font-bold text-sm">请先确认左侧报名信息无误</p>
                        <p className="text-slate-400 text-xs mt-1">点击"确认无误，去上传作品"按钮后解锁上传</p>
                      </div>
                    </div>
                  )}
                  <h3 className="text-2xl font-black text-slate-900 tracking-tight mb-6">作品上传</h3>

                  {finalSubmitted && (
                    <div className="mb-6 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 flex items-center gap-3 text-sm text-green-700">
                      <Lock size={18} />
                      最终作品已提交，文件已锁定。当前仅支持下载查看，不可再修改或删除。
                    </div>
                  )}

                  {!finalSubmitted && submissionClosed && (
                    <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 flex items-center gap-3 text-sm text-red-700">
                      <Lock size={18} />
                      作品提交通道已关闭，当前不可再上传、删除或最终提交，但仍可查看已上传文件。
                    </div>
                  )}

                  {/* Dropzone */}
                  <div
                    onClick={() => canEditUploads && fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleDrop}
                    className={`bg-slate-50 rounded-2xl p-8 border-2 border-dashed flex flex-col items-center justify-center text-center group transition-all mb-8 ${
                      canEditUploads
                        ? 'border-slate-200 hover:border-blue-300 hover:bg-blue-50/50 cursor-pointer'
                        : 'border-slate-200 cursor-not-allowed opacity-80'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept=".zip,.rar,.7z"
                      className="hidden"
                      onChange={(e) => {
                        handleFileSelect(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <div className="w-16 h-16 bg-white rounded-2xl shadow-sm border border-slate-100 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                      <CloudUpload className="text-blue-600" size={32} />
                    </div>
                    <p className="text-slate-900 font-bold mb-2">
                      请上传打包好的参赛作品压缩包。文件上传后会先保存为草稿，点击下方按钮才会最终提交。
                    </p>
                    <p className="text-xs text-slate-400 font-medium">
                      点击选择文件，或拖拽文件到此处（.zip / .rar / .7z）
                    </p>
                  </div>

                  {/* 上传消息 */}
                  <AnimatePresence>
                    {uploadMsg && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className={`flex items-center gap-2 text-sm px-4 py-3 rounded-xl mb-4 ${
                          uploadMsg.type === 'ok' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
                        }`}
                      >
                        {uploadMsg.type === 'ok' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                        {uploadMsg.text}
                        <button onClick={() => setUploadMsg(null)} className="ml-auto">
                          <X size={14} />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* File List */}
                  <div className="flex-1 space-y-4 overflow-y-auto pr-1">
                    {uploadFiles.map((uf) => (
                      <div key={uf.id} className="bg-[#f8f9ff] p-4 rounded-2xl border border-blue-50 flex items-center gap-4 group">
                        <div className="w-10 h-10 rounded-xl bg-white border border-slate-100 flex items-center justify-center text-slate-400">
                          <FileArchive size={20} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-center mb-1.5">
                            <span className="text-sm font-bold text-slate-900 truncate">{uf.displayName}</span>
                            <span className="text-[10px] font-bold text-slate-400 shrink-0">
                              {uf.status === 'uploading'
                                ? `${uf.progress}% · ${fmtSize(uf.fileSize)}`
                                : uf.status === 'complete'
                                  ? finalSubmitted
                                    ? '✓ 已最终提交'
                                    : '✓ 草稿已保存'
                                  : uf.status === 'failed'
                                    ? '✗ 失败'
                                    : fmtSize(uf.fileSize)}
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                            <div
                              style={{ width: `${uf.status === 'complete' ? 100 : uf.progress}%`, transition: 'width 0.3s ease' }}
                              className={`h-full rounded-full ${
                                uf.status === 'failed' ? 'bg-red-500' : uf.status === 'complete' ? 'bg-green-500' : 'bg-blue-600'
                              }`}
                            />
                          </div>
                          {uf.status === 'failed' && uf.error && <p className="text-[10px] text-red-500 mt-1">{uf.error}</p>}
                          {uf.upload_time && <p className="text-[10px] text-slate-400 mt-1">上传时间：{uf.upload_time}</p>}
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {uf.submission_id && uf.status === 'complete' && (
                            <button
                              onClick={() => handleDownloadFile(uf.submission_id, uf.stored_name || uf.displayName)}
                              className="text-slate-400 hover:text-blue-600 transition-colors p-1"
                              title="下载查看"
                            >
                              <Download size={18} />
                            </button>
                          )}
                          {canEditUploads && uf.status !== 'uploading' && (
                            <button
                              onClick={() => handleDeleteFile(uf.id, uf.submission_id)}
                              className="text-slate-300 hover:text-red-500 transition-colors p-1"
                              title="删除文件"
                            >
                              <Trash2 size={18} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}

                    {uploadFiles.length === 0 && <div className="text-center py-10 text-slate-300 text-sm">暂无文件</div>}
                  </div>

                  {/* Final Submit Button */}
                  <div className="mt-8">
                    <button
                      onClick={handleFinalSubmit}
                      disabled={
                        !canEditUploads ||
                        finalizing ||
                        isAnyUploading ||
                        hasFailedUpload ||
                        uploadedCount === 0
                      }
                      className="w-full py-5 bg-[#003fb1] hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-2xl font-black text-xl shadow-[0_10px_30px_-10px_rgba(0,63,177,0.5)] transform hover:-translate-y-1 transition-all active:scale-[0.98] uppercase tracking-wider flex items-center justify-center group"
                    >
                      {finalizing ? (
                        <>
                          <Loader2 size={24} className="animate-spin mr-2" />
                          正在最终提交...
                        </>
                      ) : finalSubmitted ? (
                        <>
                          <CheckCircle2 size={24} className="mr-2" />
                          最终作品已提交
                        </>
                      ) : isAnyUploading ? (
                        <>
                          <Loader2 size={24} className="animate-spin mr-2" />
                          草稿上传中...
                        </>
                      ) : hasFailedUpload ? (
                        <>
                          <AlertCircle size={24} className="mr-2" />
                          请先处理失败文件
                        </>
                      ) : (
                        <>
                          确认提交最终作品
                          <ChevronRight className="ml-2 group-hover:translate-x-1 transition-transform" />
                        </>
                      )}
                    </button>
                    <p className="text-xs text-slate-400 mt-3 leading-relaxed">
                      已上传草稿文件 {uploadedCount} 个。点击上方按钮后将锁定作品，之后仅可下载查看，不可再修改或删除。
                    </p>
                  </div>
                </motion.div>
              </div>
            </div>
          </div>
        </div>

        {/* Contact Modal */}
        <AnimatePresence>
          {showContactModal && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowContactModal(false)}
                className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 20 }}
                className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 bg-white rounded-3xl shadow-2xl p-8 w-full max-w-md border border-slate-100"
              >
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-black text-slate-900">信息修改申请</h3>
                  <button onClick={() => setShowContactModal(false)} className="p-1 text-slate-400 hover:text-slate-600">
                    <X size={20} />
                  </button>
                </div>
                <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
                  <p>为确保比赛公平性，选手不可自行修改报名信息。如信息确有错误，请通过以下方式联系组委会：</p>
                  <div className="bg-blue-50 rounded-2xl p-5 space-y-3">
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest w-16">邮箱</span>
                      <span className="font-bold text-slate-900">competition@ssu.ac.kr</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest w-16">微信</span>
                      <span className="font-bold text-slate-900">SSU_AI_2024</span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400">请在邮件或消息中注明队伍名称、需修改的字段以及正确信息。</p>
                </div>
                <button
                  onClick={() => setShowContactModal(false)}
                  className="w-full mt-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm transition-colors"
                >
                  我知道了
                </button>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* Mobile Menu Overlay */}
        <AnimatePresence>
          {isMobileMenuOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsMobileMenuOpen(false)}
                className="fixed inset-0 bg-black/50 backdrop-blur-sm z-30 lg:hidden"
              />
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="fixed inset-y-0 left-0 w-72 bg-white z-40 p-6 flex flex-col lg:hidden"
              >
                <div className="flex items-center justify-between mb-10">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold">U</div>
                    <span className="font-bold">Competition</span>
                  </div>
                  <button onClick={() => setIsMobileMenuOpen(false)} className="p-2 text-slate-400">
                    <X size={24} />
                  </button>
                </div>
                <nav className="flex-1 space-y-2">
                  <SidebarItem icon={LayoutDashboard} label="概览" active />
                </nav>
                <div className="mt-auto">
                  <SidebarItem icon={Settings} label="设置" />
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

// ── 根组件 ────────────────────────────────────────────────
export default function App() {
  const [token, setTokenState] = useState<string | null>(getToken());

  const handleLogin = (t: string) => setTokenState(t);
  const handleLogout = () => {
    clearToken();
    setTokenState(null);
  };

  if (!token) return <LoginPage onLogin={handleLogin} />;
  return <Dashboard token={token} onLogout={handleLogout} />;
}
