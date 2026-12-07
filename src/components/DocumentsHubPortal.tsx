import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  UploadCloud,
  Download,
  Eye,
  Trash2,
  Filter,
  Search,
  CheckCircle2,
  FileSpreadsheet,
  Image as ImageIcon,
  FileCode,
  File,
  ShieldCheck,
  User,
  Clock,
  Sparkles,
  AlertCircle,
  X,
  ExternalLink,
} from 'lucide-react';
import {
  SharedDocument,
  DocumentFileType,
  DocumentCategory,
  UserAccount,
  PortalTheme,
} from '../types';
import { pushDocumentsToServer } from '../utils/realtimeSync';
import { generateUUID } from '../utils/offlineStorage';

interface DocumentsHubPortalProps {
  currentUser: UserAccount;
  users: Record<string, UserAccount>;
  theme: PortalTheme;
  onShowToast: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

const STORAGE_KEY_DOCS = 'therapy_hub_documents_v1';

const INITIAL_DOCS: SharedDocument[] = [
  {
    id: 'doc-seed-1',
    title: 'PECHS Clinical Assessment Protocol Template',
    fileName: 'Clinical_Assessment_Protocol_2026.docx',
    fileSize: 145000,
    fileType: 'word',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    dataUrl: '',
    uploadedByUsername: 'zohaib',
    uploadedByName: 'Zohaib Anwar',
    uploadedByRole: 'admin',
    uploadedByDept: 'Clinical Director',
    uploadedAt: new Date(Date.now() - 3600000 * 48).toISOString(),
    formattedDate: 'Sep 16, 2026',
    category: 'Assessment',
    recipient: 'all',
    recipientName: 'All Staff',
    notes: 'Official standard protocol for pediatric speech & occupational intake evaluations.',
    downloadCount: 14,
  },
  {
    id: 'doc-seed-2',
    title: 'Monthly Patient Session Logs Template',
    fileName: 'Therapy_Session_Tracker_Master.xlsx',
    fileSize: 98000,
    fileType: 'excel',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    dataUrl: '',
    uploadedByUsername: 'admin',
    uploadedByName: 'System Administrator',
    uploadedByRole: 'admin',
    uploadedByDept: 'PECHS Campus',
    uploadedAt: new Date(Date.now() - 3600000 * 18).toISOString(),
    formattedDate: 'Sep 17, 2026',
    category: 'Administrative / Form',
    recipient: 'all',
    recipientName: 'All Staff',
    notes: 'Excel spreadsheet for recording monthly clinical progress and slot distribution.',
    downloadCount: 9,
  },
];

export const DocumentsHubPortal: React.FC<DocumentsHubPortalProps> = ({
  currentUser,
  users,
  theme,
  onShowToast,
}) => {
  const isAdmin = currentUser.role === 'admin' || currentUser.category === 'admin';

  // State: Documents List
  const [documents, setDocuments] = useState<SharedDocument[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_DOCS);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error('Error loading documents', e);
    }
    return INITIAL_DOCS;
  });

  // Save to storage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(documents));
    } catch (e) {
      console.error('Error saving documents to storage', e);
    }
  }, [documents]);

  // Real-time server sync & cross-tab updates
  useEffect(() => {
    // 1. Initial fetch from server
    fetch('/api/documents')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.documents) && data.documents.length > 0) {
          setDocuments((prev) => {
            const map = new Map<string, SharedDocument>();
            data.documents.forEach((d: SharedDocument) => map.set(d.id, d));
            prev.forEach((d) => {
              if (!map.has(d.id)) map.set(d.id, d);
            });
            return Array.from(map.values());
          });
        }
      })
      .catch((e) => console.warn('Could not fetch remote documents:', e));

    // 2. BroadcastChannel real-time listener
    let channel: BroadcastChannel | null = null;
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        channel = new BroadcastChannel('therapy_hub_realtime_channel');
        channel.onmessage = (e) => {
          if (e.data?.type === 'documents_updated') {
            const { documents: remoteDocs, newDocument, deletedDocId } = e.data.data || {};
            if (Array.isArray(remoteDocs)) {
              setDocuments(remoteDocs);
            } else if (newDocument) {
              setDocuments((prev) => [newDocument, ...prev.filter((d) => d.id !== newDocument.id)]);
            } else if (deletedDocId) {
              setDocuments((prev) => prev.filter((d) => d.id !== deletedDocId));
            }
          }
        };
      }
    } catch (e) {}

    return () => {
      channel?.close();
    };
  }, []);

  // Upload Form State
  const [isUploading, setIsUploading] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [categoryInput, setCategoryInput] = useState<DocumentCategory>('Progress Report');
  const [notesInput, setNotesInput] = useState('');
  const [targetRecipient, setTargetRecipient] = useState<string>('admin'); // 'admin', 'all', or therapist username
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [fileTypeFilter, setFileTypeFilter] = useState<'all' | DocumentFileType>('all');
  const [therapistFilter, setTherapistFilter] = useState<string>('all');

  // Modals
  const [previewDoc, setPreviewDoc] = useState<SharedDocument | null>(null);
  const [docToDelete, setDocToDelete] = useState<SharedDocument | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Detect file type from filename and mime
  const detectFileType = (file: File): DocumentFileType => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (['xlsx', 'xls', 'csv'].includes(ext)) return 'excel';
    if (['docx', 'doc'].includes(ext)) return 'word';
    if (['pptx', 'ppt'].includes(ext)) return 'powerpoint';
    if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) return 'image';
    if (ext === 'pdf') return 'pdf';
    return 'other';
  };

  const handleFileSelect = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];

    // Limit to 10MB to maintain localStorage reliability
    if (file.size > 10 * 1024 * 1024) {
      onShowToast('File size exceeds 10MB limit. Please upload a smaller file.', 'error');
      return;
    }

    setSelectedFile(file);
    if (!titleInput.trim()) {
      // Suggest clean title from filename
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
      setTitleInput(cleanName);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files);
    }
  };

  // Convert File to base64 dataUrl
  const readFileAsDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const handleSubmitUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      onShowToast('Please select a file to upload.', 'warning');
      return;
    }
    if (!titleInput.trim()) {
      onShowToast('Please enter a document title.', 'warning');
      return;
    }

    try {
      setIsUploading(true);
      const dataUrl = await readFileAsDataUrl(selectedFile);
      const fileType = detectFileType(selectedFile);
      const now = new Date();

      let recipientValue = targetRecipient;
      let recipientNameValue = 'Main Admin (Zohaib Anwar)';

      if (isAdmin) {
        if (targetRecipient === 'all') {
          recipientValue = 'all';
          recipientNameValue = 'All Staff';
        } else {
          recipientValue = targetRecipient;
          recipientNameValue = users[targetRecipient]?.name || targetRecipient;
        }
      } else {
        // Therapist always sends directly to main admin
        recipientValue = 'admin';
        recipientNameValue = 'Lead Admin (Zohaib Anwar)';
      }

      const newDoc: SharedDocument = {
        id: `doc-${generateUUID().slice(0, 12)}`,
        title: titleInput.trim(),
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
        fileType,
        mimeType: selectedFile.type || 'application/octet-stream',
        dataUrl,
        uploadedByUsername: currentUser.username,
        uploadedByName: currentUser.name,
        uploadedByRole: currentUser.role,
        uploadedByDept: currentUser.dept || currentUser.title || (isAdmin ? 'Director' : 'Therapist'),
        uploadedAt: now.toISOString(),
        formattedDate: now.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        category: categoryInput,
        recipient: recipientValue,
        recipientName: recipientNameValue,
        notes: notesInput.trim() || undefined,
        downloadCount: 0,
      };

      const updatedDocs = [newDoc, ...documents];
      setDocuments(updatedDocs);
      pushDocumentsToServer(updatedDocs, newDoc, undefined, currentUser.name);

      // Reset form
      setSelectedFile(null);
      setTitleInput('');
      setNotesInput('');
      setIsUploading(false);

      onShowToast(
        isAdmin
          ? `File "${newDoc.fileName}" published & synced successfully across all devices.`
          : `✅ File "${newDoc.fileName}" sent directly to Lead Admin (Zohaib Anwar) & synced online!`,
        'success'
      );
    } catch (err) {
      console.error('File upload error', err);
      setIsUploading(false);
      onShowToast('Failed to process file upload. Please try again.', 'error');
    }
  };

  // Instant native download trigger
  const handleDownload = (doc: SharedDocument) => {
    if (!doc.dataUrl) {
      onShowToast(
        `This is a system template (${doc.fileName}). Downloading generated sample file...`,
        'info'
      );
      // Generate a quick downloadable blob for demo templates
      const dummyContent = `Therapy Hub PECHS\nDocument: ${doc.title}\nCategory: ${doc.category}\nUploaded By: ${doc.uploadedByName}\nDate: ${doc.formattedDate}\nNotes: ${doc.notes || 'None'}`;
      const blob = new Blob([dummyContent], { type: 'text/plain' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = doc.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      return;
    }

    const link = document.createElement('a');
    link.href = doc.dataUrl;
    link.download = doc.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Increment download count
    const updatedDocs = documents.map((d) =>
      d.id === doc.id ? { ...d, downloadCount: (d.downloadCount || 0) + 1 } : d
    );
    setDocuments(updatedDocs);
    pushDocumentsToServer(updatedDocs, undefined, undefined, currentUser.name);

    onShowToast(`Downloading "${doc.fileName}"...`, 'success');
  };

  const handleRequestDelete = (doc: SharedDocument) => {
    setDocToDelete(doc);
  };

  const handleConfirmDelete = () => {
    if (!docToDelete) return;
    const docId = docToDelete.id;
    const docName = docToDelete.fileName;
    const updatedDocs = documents.filter((d) => d.id !== docId);
    setDocuments(updatedDocs);
    pushDocumentsToServer(updatedDocs, undefined, docId, currentUser.name);
    setDocToDelete(null);
    onShowToast(`Document "${docName}" removed from registry and synced.`, 'info');
  };

  // Format bytes to readable size
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  // Filter documents based on role and active filters
  const visibleDocuments = documents.filter((doc) => {
    // Access control:
    // Admin sees everything
    // Therapist sees files they uploaded, OR files sent to 'all', OR files sent specifically to them
    if (!isAdmin) {
      const isMyUpload = doc.uploadedByUsername === currentUser.username;
      const isPublic = doc.recipient === 'all';
      const isDirectToMe = doc.recipient === currentUser.username;
      if (!isMyUpload && !isPublic && !isDirectToMe) return false;
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match =
        doc.title.toLowerCase().includes(q) ||
        doc.fileName.toLowerCase().includes(q) ||
        doc.uploadedByName.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q) ||
        (doc.notes && doc.notes.toLowerCase().includes(q));
      if (!match) return false;
    }

    // File type filter
    if (fileTypeFilter !== 'all' && doc.fileType !== fileTypeFilter) {
      return false;
    }

    // Therapist filter (Admin only)
    if (therapistFilter !== 'all' && doc.uploadedByUsername !== therapistFilter) {
      return false;
    }

    return true;
  });

  // Icon selector based on file type
  const getFileIcon = (type: DocumentFileType) => {
    switch (type) {
      case 'excel':
        return <FileSpreadsheet className="w-5 h-5 text-emerald-400" />;
      case 'word':
        return <FileText className="w-5 h-5 text-blue-400" />;
      case 'image':
        return <ImageIcon className="w-5 h-5 text-amber-400" />;
      case 'pdf':
        return <File className="w-5 h-5 text-rose-400" />;
      case 'powerpoint':
        return <FileCode className="w-5 h-5 text-orange-400" />;
      default:
        return <FileText className="w-5 h-5 text-slate-400" />;
    }
  };

  // Theme styling
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const isWarmLinen = theme === 'warm-linen';
  const isObsidian = theme === 'obsidian';
  const isEmerald = theme === 'emerald';
  const isSapphire = theme === 'sapphire';
  const isAmethyst = theme === 'amethyst';
  const isNordic = theme === 'nordic';

  const cardBg = isWarmLinen
    ? 'bg-[#fcfbf7] border-[#e2ddd1] text-stone-900'
    : isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : isObsidian
    ? 'bg-neutral-900 border-neutral-800 text-neutral-100'
    : isEmerald
    ? 'bg-[#061914] border-[#15463b] text-emerald-50'
    : isSapphire
    ? 'bg-[#090f26] border-indigo-950/80 text-indigo-50'
    : isAmethyst
    ? 'bg-[#12081f] border-purple-950/80 text-purple-50'
    : isNordic
    ? 'bg-[#131d2b] border-slate-700/60 text-slate-100'
    : 'bg-slate-900 border-slate-800 text-white';

  const secondaryBg = isWarmLinen
    ? 'bg-[#f4f1ea] border-[#e2ddd1]'
    : isLight
    ? 'bg-slate-50 border-slate-200'
    : isObsidian
    ? 'bg-black border-neutral-800'
    : isEmerald
    ? 'bg-[#09221c] border-[#15463b]'
    : isSapphire
    ? 'bg-[#0c1433] border-indigo-950'
    : isAmethyst
    ? 'bg-[#170b28] border-purple-950'
    : isNordic
    ? 'bg-[#162233] border-slate-700/60'
    : 'bg-slate-950 border-slate-800';

  const inputStyle = isLight
    ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white'
    : 'bg-slate-950 border-slate-700/80 text-white placeholder:text-slate-500 focus:border-cyan-500';

  const labelStyle = isLight
    ? 'block text-xs font-semibold text-slate-700 mb-1'
    : 'block text-xs font-semibold text-slate-300 mb-1';

  const modalBoxStyle = isLight
    ? 'bg-white border border-slate-300 text-slate-900 rounded-2xl w-full p-5 space-y-4 shadow-2xl'
    : 'bg-slate-900 border border-slate-700 text-white rounded-2xl w-full p-5 space-y-4 shadow-2xl';

  // Stats
  const excelCount = documents.filter((d) => d.fileType === 'excel').length;
  const wordCount = documents.filter((d) => d.fileType === 'word' || d.fileType === 'powerpoint').length;
  const imageCount = documents.filter((d) => d.fileType === 'image').length;
  const pdfCount = documents.filter((d) => d.fileType === 'pdf').length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div
        className={`p-5 rounded-2xl border shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${cardBg}`}
      >
        <div className="flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-md">
            <UploadCloud className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={`text-lg font-extrabold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                Clinical Documents & Files Hub
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  isLight
                    ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                    : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                }`}
              >
                Direct Admin Delivery
              </span>
            </div>
            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'} mt-0.5`}>
              {isAdmin
                ? 'Central repository of files, Excel sheets, progress reports, and images uploaded by clinic therapists.'
                : 'Upload your session reports, pictures, or MS Office documents. Files are sent directly to Lead Admin (Zohaib Anwar).'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const el = document.getElementById('upload-section');
              el?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-cyan-950/30 cursor-pointer transition-all"
          >
            <UploadCloud className="w-4 h-4" />
            <span>Upload New File</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Badges */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className={`p-3.5 rounded-xl border ${secondaryBg} flex items-center justify-between`}>
          <div>
            <div className={`text-[10px] uppercase font-bold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Total Files</div>
            <div className={`text-xl font-extrabold font-mono tabular-nums mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>{documents.length}</div>
          </div>
          <FileText className="w-7 h-7 text-indigo-500 opacity-70" />
        </div>

        <div className={`p-3.5 rounded-xl border ${secondaryBg} flex items-center justify-between`}>
          <div>
            <div className={`text-[10px] uppercase font-bold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>Excel Sheets</div>
            <div className={`text-xl font-extrabold font-mono tabular-nums mt-0.5 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>{excelCount}</div>
          </div>
          <FileSpreadsheet className="w-7 h-7 text-emerald-500 opacity-70" />
        </div>

        <div className={`p-3.5 rounded-xl border ${secondaryBg} flex items-center justify-between`}>
          <div>
            <div className={`text-[10px] uppercase font-bold ${isLight ? 'text-blue-700' : 'text-blue-400'}`}>Word / PPT</div>
            <div className={`text-xl font-extrabold font-mono tabular-nums mt-0.5 ${isLight ? 'text-blue-700' : 'text-blue-400'}`}>{wordCount}</div>
          </div>
          <FileText className="w-7 h-7 text-blue-500 opacity-70" />
        </div>

        <div className={`p-3.5 rounded-xl border ${secondaryBg} flex items-center justify-between`}>
          <div>
            <div className={`text-[10px] uppercase font-bold ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>Images & PDFs</div>
            <div className={`text-xl font-extrabold font-mono tabular-nums mt-0.5 ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>{imageCount + pdfCount}</div>
          </div>
          <ImageIcon className="w-7 h-7 text-amber-500 opacity-70" />
        </div>
      </div>

      {/* Upload Box (Responsive Drag & Drop) */}
      <div id="upload-section" className={`p-5 rounded-2xl border ${cardBg} shadow-lg space-y-4`}>
        <div className={`flex flex-wrap items-center justify-between gap-2 border-b pb-3 ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
          <div className="flex items-center gap-2">
            <UploadCloud className={`w-4 h-4 ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`} />
            <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {isAdmin ? 'Upload Clinic Form / Protocol' : 'Upload Document to Admin (Zohaib Anwar)'}
            </h3>
          </div>
          <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Accepts: Excel (.xlsx, .csv), Word (.docx), PPT, Images (JPG, PNG), PDF
          </span>
        </div>

        <form onSubmit={handleSubmitUpload} className="space-y-4">
          {/* Drag & Drop Area */}
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
              dragActive
                ? 'border-cyan-500 bg-cyan-500/10'
                : selectedFile
                ? isLight
                  ? 'border-emerald-400 bg-emerald-50'
                  : 'border-emerald-500/60 bg-emerald-500/10'
                : isLight
                ? 'border-slate-300 hover:border-cyan-500 bg-slate-50'
                : 'border-slate-700/80 hover:border-slate-600 bg-black/20'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              onChange={(e) => handleFileSelect(e.target.files)}
              className="hidden"
              accept=".xlsx,.xls,.csv,.docx,.doc,.pptx,.ppt,.pdf,.png,.jpg,.jpeg,.webp,.txt"
            />

            {selectedFile ? (
              <div className="flex flex-col items-center gap-2">
                <div className={`p-3 rounded-full border ${isLight ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'}`}>
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div className={`font-bold text-sm ${isLight ? 'text-slate-900' : 'text-white'}`}>{selectedFile.name}</div>
                <div className={`text-xs font-mono ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                  {formatBytes(selectedFile.size)} • Click to replace file
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className={`p-3 rounded-full border ${isLight ? 'bg-cyan-50 text-cyan-700 border-cyan-200' : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'}`}>
                  <UploadCloud className="w-6 h-6" />
                </div>
                <div className={`text-xs sm:text-sm font-semibold ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                  Drag & drop file here, or <span className={`underline ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>browse device</span>
                </div>
                <div className="text-[11px] text-slate-500 max-w-sm">
                  MS Excel sheets, Word assessments, clinical photos, or PDF reports (Max 10MB)
                </div>
              </div>
            )}
          </div>

          {/* Form Metadata Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelStyle}>
                Document Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="e.g. Speech Intake Assessment - Hamza"
                required
                className={`w-full border rounded-xl p-2.5 text-xs focus:outline-none ${inputStyle}`}
              />
            </div>

            <div>
              <label className={labelStyle}>
                Category
              </label>
              <select
                value={categoryInput}
                onChange={(e) => setCategoryInput(e.target.value as DocumentCategory)}
                className={`w-full border rounded-xl p-2.5 text-xs focus:outline-none cursor-pointer ${inputStyle}`}
              >
                <option value="Progress Report">Progress Report</option>
                <option value="Assessment">Assessment</option>
                <option value="Treatment Plan">Treatment Plan</option>
                <option value="Prescription / Note">Prescription / Note</option>
                <option value="Administrative / Form">Administrative / Form</option>
                <option value="Official Notice">Official Notice</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className={labelStyle}>
                Delivery Target
              </label>
              {isAdmin ? (
                <select
                  value={targetRecipient}
                  onChange={(e) => setTargetRecipient(e.target.value)}
                  className={`w-full border rounded-xl p-2.5 text-xs focus:outline-none cursor-pointer ${inputStyle}`}
                >
                  <option value="all">All Clinic Staff (Broadcast)</option>
                  {(Object.values(users) as UserAccount[])
                    .filter((u) => u.role === 'staff')
                    .map((u) => (
                      <option key={u.username} value={u.username}>
                        {u.name} ({u.dept || 'Staff'})
                      </option>
                    ))}
                </select>
              ) : (
                <div className={`w-full border rounded-xl p-2.5 text-xs font-semibold flex items-center gap-1.5 ${
                  isLight
                    ? 'bg-cyan-50 border-cyan-200 text-cyan-900'
                    : 'bg-slate-950 border-slate-700/80 text-cyan-300'
                }`}>
                  <ShieldCheck className={`w-3.5 h-3.5 ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`} />
                  <span>Main Admin (Zohaib Anwar)</span>
                </div>
              )}
            </div>
          </div>

          <div>
            <label className={labelStyle}>
              Notes / Clinical Remarks for Admin
            </label>
            <input
              type="text"
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              placeholder="e.g. Please review patient sensory assessment and sign off on session goals."
              className={`w-full border rounded-xl p-2.5 text-xs focus:outline-none ${inputStyle}`}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setSelectedFile(null);
                setTitleInput('');
                setNotesInput('');
              }}
              className={`px-4 py-2 rounded-xl text-xs font-medium cursor-pointer transition-colors border ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
              }`}
            >
              Clear
            </button>

            <button
              type="submit"
              disabled={isUploading || !selectedFile}
              className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-md cursor-pointer ${
                selectedFile && !isUploading
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-950/30'
                  : isLight
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              <UploadCloud className="w-4 h-4" />
              <span>{isUploading ? 'Uploading...' : 'Confirm & Upload File'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Documents Registry Table & Filter Bar */}
      <div className={`p-5 rounded-2xl border ${cardBg} shadow-lg space-y-4`}>
        {/* Filter Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Search documents by name, category, uploader..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`w-full border rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none ${inputStyle}`}
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* File Type Filter Pills */}
            <div className={`flex items-center p-1 rounded-xl border text-xs ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-black/30 border-slate-700/80'
            }`}>
              <button
                type="button"
                onClick={() => setFileTypeFilter('all')}
                className={`px-2.5 py-1 rounded-lg font-semibold text-[11px] transition-colors cursor-pointer ${
                  fileTypeFilter === 'all'
                    ? 'bg-cyan-600 text-white shadow-xs'
                    : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFileTypeFilter('excel')}
                className={`px-2.5 py-1 rounded-lg font-semibold text-[11px] transition-colors cursor-pointer ${
                  fileTypeFilter === 'excel'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                }`}
              >
                Excel
              </button>
              <button
                type="button"
                onClick={() => setFileTypeFilter('word')}
                className={`px-2.5 py-1 rounded-lg font-semibold text-[11px] transition-colors cursor-pointer ${
                  fileTypeFilter === 'word'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                }`}
              >
                Word
              </button>
              <button
                type="button"
                onClick={() => setFileTypeFilter('image')}
                className={`px-2.5 py-1 rounded-lg font-semibold text-[11px] transition-colors cursor-pointer ${
                  fileTypeFilter === 'image'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                }`}
              >
                Images
              </button>
              <button
                type="button"
                onClick={() => setFileTypeFilter('pdf')}
                className={`px-2.5 py-1 rounded-lg font-semibold text-[11px] transition-colors cursor-pointer ${
                  fileTypeFilter === 'pdf'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                }`}
              >
                PDF
              </button>
            </div>

            {/* If Admin: Filter by Therapist */}
            {isAdmin && (
              <select
                value={therapistFilter}
                onChange={(e) => setTherapistFilter(e.target.value)}
                className={`border rounded-xl px-2.5 py-1.5 text-xs focus:outline-none cursor-pointer ${inputStyle}`}
              >
                <option value="all">Filter: All Staff</option>
                {(Object.values(users) as UserAccount[])
                  .filter((u) => u.role !== 'parent')
                  .map((u) => (
                  <option key={u.username} value={u.username}>
                    {u.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Documents Table */}
        <div className={`overflow-x-auto rounded-xl border ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className={`border-b font-semibold uppercase text-[10px] ${
                isLight ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-black/30 border-slate-800 text-slate-400'
              }`}>
                <th className="p-3">File / Document Name</th>
                <th className="p-3">Category</th>
                <th className="p-3">Uploaded By</th>
                <th className="p-3">Target</th>
                <th className="p-3">Size / Date</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800/70'}`}>
              {visibleDocuments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    No documents found matching the filter criteria.
                  </td>
                </tr>
              ) : (
                visibleDocuments.map((doc) => {
                  const isUploader = doc.uploadedByUsername === currentUser.username;

                  return (
                    <tr
                      key={doc.id}
                      className={`transition-colors group ${
                        isLight ? 'hover:bg-slate-50 text-slate-800' : 'hover:bg-white/5 text-slate-200'
                      }`}
                    >
                      {/* File Details */}
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          <div className={`p-2 rounded-xl border shrink-0 ${
                            isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-800/80 border-slate-700'
                          }`}>
                            {getFileIcon(doc.fileType)}
                          </div>
                          <div className="min-w-0">
                            <div className={`font-bold truncate max-w-xs sm:max-w-sm flex items-center gap-1.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                              <span>{doc.title}</span>
                            </div>
                            <div className={`text-[11px] font-mono truncate max-w-xs mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                              {doc.fileName}
                            </div>
                            {doc.notes && (
                              <div className={`text-[10px] italic truncate max-w-xs mt-0.5 ${isLight ? 'text-cyan-700' : 'text-cyan-300/90'}`}>
                                Note: {doc.notes}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          isLight
                            ? 'bg-slate-100 text-slate-700 border-slate-300'
                            : 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}>
                          {doc.category}
                        </span>
                      </td>

                      {/* Uploaded By */}
                      <td className="p-3 whitespace-nowrap">
                        <div className={`font-semibold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>{doc.uploadedByName}</div>
                        <div className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                          {doc.uploadedByDept || (doc.uploadedByRole === 'admin' ? 'Admin' : 'Staff')}
                        </div>
                      </td>

                      {/* Target */}
                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 w-max border ${
                            doc.recipient === 'admin'
                              ? isLight
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                              : isLight
                              ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                              : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20'
                          }`}
                        >
                          {doc.recipient === 'admin' ? (
                            <>
                              <ShieldCheck className={`w-3 h-3 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                              <span>Admin Only</span>
                            </>
                          ) : (
                            <>
                              <User className={`w-3 h-3 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                              <span>{doc.recipientName || 'All Staff'}</span>
                            </>
                          )}
                        </span>
                      </td>

                      {/* Size & Date */}
                      <td className={`p-3 whitespace-nowrap text-[11px] font-mono tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        <div>{formatBytes(doc.fileSize)}</div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <Clock className="w-2.5 h-2.5" />
                          <span>{doc.formattedDate}</span>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="p-3 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Preview / View Details Button */}
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            title="View Document Details"
                            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                              isLight
                                ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                                : 'bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Download Button */}
                          <button
                            type="button"
                            onClick={() => handleDownload(doc)}
                            className={`px-2.5 py-1.5 rounded-lg border transition-all font-semibold flex items-center gap-1 text-[11px] cursor-pointer ${
                              isLight
                                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border-emerald-500/30'
                            }`}
                            title={`Download ${doc.fileName}`}
                          >
                            <Download className="w-3 h-3" />
                            <span>Download</span>
                          </button>

                          {/* Delete Button (Admin or Author) */}
                          {(isAdmin || isUploader) && (
                            <button
                              type="button"
                              onClick={() => handleRequestDelete(doc)}
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                isLight
                                  ? 'bg-rose-50 text-rose-600 hover:bg-rose-100 border-rose-200'
                                  : 'text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 border-rose-500/30'
                              }`}
                              title="Delete file"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Document Preview & Details Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className={`max-w-2xl ${modalBoxStyle}`}>
            <div className={`flex items-center justify-between border-b pb-3 ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl border ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-800 border-slate-700'}`}>
                  {getFileIcon(previewDoc.fileType)}
                </div>
                <div>
                  <h3 className={`font-bold text-sm ${isLight ? 'text-slate-900' : 'text-white'}`}>{previewDoc.title}</h3>
                  <p className={`text-[11px] font-mono ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{previewDoc.fileName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className={`p-1 rounded-lg cursor-pointer ${isLight ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white'}`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {previewDoc.fileType === 'image' && previewDoc.dataUrl ? (
              <div className={`flex items-center justify-center rounded-xl p-2 max-h-[420px] overflow-hidden border ${
                isLight ? 'bg-slate-100 border-slate-200' : 'bg-black/40 border-slate-800'
              }`}>
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[400px] max-w-full object-contain rounded-lg"
                />
              </div>
            ) : (
              <div className={`border rounded-xl p-4 space-y-3 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
              }`}>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className={`text-[11px] block ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Category</span>
                    <span className={`font-semibold ${isLight ? 'text-slate-900' : 'text-white'}`}>{previewDoc.category}</span>
                  </div>
                  <div>
                    <span className={`text-[11px] block ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>File Size</span>
                    <span className={`font-semibold font-mono ${isLight ? 'text-slate-900' : 'text-white'}`}>{formatBytes(previewDoc.fileSize)}</span>
                  </div>
                  <div>
                    <span className={`text-[11px] block ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Uploaded By</span>
                    <span className={`font-semibold ${isLight ? 'text-slate-900' : 'text-white'}`}>{previewDoc.uploadedByName} ({previewDoc.uploadedByDept || 'Staff'})</span>
                  </div>
                  <div>
                    <span className={`text-[11px] block ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Upload Date</span>
                    <span className={`font-semibold ${isLight ? 'text-slate-900' : 'text-white'}`}>{previewDoc.formattedDate}</span>
                  </div>
                </div>

                {previewDoc.notes && (
                  <div className={`pt-2 border-t ${isLight ? 'border-slate-200' : 'border-slate-800/80'}`}>
                    <span className={`text-[11px] block ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Clinical Remarks / Note:</span>
                    <p className={`text-xs mt-0.5 ${isLight ? 'text-cyan-800' : 'text-cyan-300'}`}>{previewDoc.notes}</p>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <span className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                Downloaded {previewDoc.downloadCount || 0} times
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className={`px-4 py-2 font-semibold rounded-xl text-xs cursor-pointer transition-colors border ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                  }`}
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleDownload(previewDoc);
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md cursor-pointer transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Document</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {docToDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className={`max-w-md ${modalBoxStyle}`}>
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-rose-50 text-rose-600 border-rose-200' : 'bg-rose-500/20 text-rose-400 border-rose-500/30'}`}>
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className={`font-bold text-sm ${isLight ? 'text-slate-900' : 'text-white'}`}>Delete Document</h3>
                <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>This action will remove the file for all clinic staff.</p>
              </div>
            </div>

            <div className={`p-3 border rounded-xl ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/80 border-slate-800'}`}>
              <div className={`font-semibold text-xs truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>{docToDelete.title}</div>
              <div className={`text-[11px] font-mono mt-0.5 truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{docToDelete.fileName}</div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDocToDelete(null)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors border ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-rose-950/30 cursor-pointer transition-all"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
