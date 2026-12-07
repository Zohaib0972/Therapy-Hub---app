import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Send,
  Users,
  User,
  ShieldCheck,
  Search,
  Bell,
  BellOff,
  CheckCheck,
  Clock,
  AlertTriangle,
  Building,
  RefreshCw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { ChatMessage, UserAccount, PortalTheme } from '../types';
import { pushMessagesToServer, initRealtimeSync } from '../utils/realtimeSync';
import { playNotificationChime, showBrowserNotification, requestBrowserNotificationPermission } from '../utils/soundUtils';
import { generateUUID } from '../utils/offlineStorage';

interface LiveMessagesPortalProps {
  currentUser: UserAccount;
  users: Record<string, UserAccount>;
  theme: PortalTheme;
  onShowToast: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

const STORAGE_KEY_CHAT = 'therapy_hub_chat_messages_v1';
const STORAGE_KEY_SOUND = 'therapy_hub_chat_sound_enabled';

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-seed-1',
    senderUsername: 'zohaib',
    senderName: 'Zohaib Anwar',
    senderRole: 'admin',
    senderDept: 'Clinical Director',
    recipient: 'all',
    recipientName: 'All Staff',
    text: 'Welcome to the Therapy Hub portal live messaging system. Use this direct channel to contact Admin or post operational questions.',
    timestamp: new Date(Date.now() - 3600000 * 24).toISOString(),
    timeFormatted: '09:00 AM',
    readBy: ['zohaib', 'admin'],
    isUrgent: false,
  },
  {
    id: 'msg-seed-2',
    senderUsername: 'admin',
    senderName: 'System Administrator',
    senderRole: 'admin',
    senderDept: 'PECHS Campus',
    recipient: 'all',
    recipientName: 'All Staff',
    text: 'Reminder: All staff must mark their GPS attendance upon arrival within the clinic geofence.',
    timestamp: new Date(Date.now() - 3600000 * 5).toISOString(),
    timeFormatted: '11:15 AM',
    readBy: ['zohaib', 'admin'],
    isUrgent: false,
  },
];

export const LiveMessagesPortal: React.FC<LiveMessagesPortalProps> = ({
  currentUser,
  users,
  theme,
  onShowToast,
}) => {
  const isAdmin = currentUser.role === 'admin' || currentUser.category === 'admin';

  // Sound notification toggle state
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_SOUND);
      return stored !== null ? JSON.parse(stored) : true;
    } catch {
      return true;
    }
  });

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    localStorage.setItem(STORAGE_KEY_SOUND, JSON.stringify(next));
    if (next) {
      playNotificationChime();
      requestBrowserNotificationPermission();
      onShowToast('🔊 Chat audio chime notifications turned ON', 'success');
    } else {
      onShowToast('🔇 Chat chime muted', 'info');
    }
  };

  // Load chat messages from localStorage
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_CHAT);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error('Error loading chat messages', e);
    }
    return INITIAL_MESSAGES;
  });

  // Save messages to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CHAT, JSON.stringify(messages));
    } catch (e) {
      console.error('Error saving chat messages', e);
    }
  }, [messages]);

  // Subscribe to real-time incoming messages
  useEffect(() => {
    const unsub = initRealtimeSync({
      onMessagesUpdate: (payload: any) => {
        const incoming = payload?.messages || payload;
        if (Array.isArray(incoming) && incoming.length > 0) {
          setMessages((prev) => {
            const lastPrevId = prev[prev.length - 1]?.id;
            const lastIncoming = incoming[incoming.length - 1];
            
            // Check if there is a new message from someone else
            if (lastIncoming && lastIncoming.id !== lastPrevId && lastIncoming.senderUsername !== currentUser.username) {
              if (soundEnabled) {
                playNotificationChime();
              }
              showBrowserNotification(
                `New message from ${lastIncoming.senderName}`,
                lastIncoming.text
              );
              onShowToast(`💬 ${lastIncoming.senderName}: "${lastIncoming.text.slice(0, 45)}${lastIncoming.text.length > 45 ? '...' : ''}"`, 'info');
            }
            return incoming;
          });
        }
      },
    });

    return () => {
      unsub();
    };
  }, [currentUser.username, soundEnabled, onShowToast]);

  // Selected conversation channel for Admin: 'all' (Broadcast) or specific therapist username
  // For Therapist: default to 'admin' (their private channel with clinic admin) or 'all' (group channel)
  const [activeChannel, setActiveChannel] = useState<string>(() => (isAdmin ? 'all' : 'admin'));
  const [inputText, setInputText] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [activeChannel, messages]);

  // Mark visible messages as read by current user
  useEffect(() => {
    const currentUsername = currentUser.username;
    let hasUnread = false;

    const updated = messages.map((msg) => {
      // Message is directed to current user or group broadcast
      const isTarget =
        msg.recipient === 'all' ||
        (isAdmin && msg.recipient === 'admin') ||
        msg.recipient === currentUsername ||
        msg.senderUsername === currentUsername;

      if (isTarget && !msg.readBy.includes(currentUsername)) {
        hasUnread = true;
        return {
          ...msg,
          readBy: [...msg.readBy, currentUsername],
        };
      }
      return msg;
    });

    if (hasUnread) {
      setMessages(updated);
    }
  }, [activeChannel, currentUser.username, isAdmin, messages]);

  // List of therapists for Admin conversation sidebar
  const therapistList = (Object.values(users) as UserAccount[]).filter((u) => u.role === 'staff');

  // Filter messages for current channel
  const filteredMessages = messages.filter((msg) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchText =
        msg.text.toLowerCase().includes(q) ||
        msg.senderName.toLowerCase().includes(q) ||
        (msg.senderDept && msg.senderDept.toLowerCase().includes(q));
      if (!matchText) return false;
    }

    if (isAdmin) {
      // If admin selected 'all', show broadcast messages
      if (activeChannel === 'all') {
        return msg.recipient === 'all';
      }
      // If admin selected a specific therapist
      return (
        (msg.senderUsername === activeChannel && msg.recipient === 'admin') ||
        (msg.recipient === activeChannel && msg.senderRole === 'admin')
      );
    } else {
      // For staff/therapist:
      if (activeChannel === 'all') {
        // Staff viewing broadcast notices
        return msg.recipient === 'all';
      }
      // Staff viewing their 1-on-1 private channel with Admin
      return (
        (msg.senderUsername === currentUser.username && msg.recipient === 'admin') ||
        (msg.recipient === currentUser.username && msg.senderRole === 'admin')
      );
    }
  });

  // Calculate unread count for staff or per therapist for admin
  const getUnreadCount = (channelKey: string): number => {
    return messages.filter((msg) => {
      if (msg.senderUsername === currentUser.username) return false;
      if (msg.readBy.includes(currentUser.username)) return false;

      if (channelKey === 'all') {
        return msg.recipient === 'all';
      }
      if (isAdmin) {
        return msg.senderUsername === channelKey && msg.recipient === 'admin';
      } else {
        return msg.recipient === currentUser.username && msg.senderRole === 'admin';
      }
    }).length;
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const now = new Date();
    const timeFormatted = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    let recipientValue: 'admin' | 'all' | string = 'admin';
    let recipientNameValue = 'Clinic Admin (Zohaib Anwar)';

    if (isAdmin) {
      if (activeChannel === 'all') {
        recipientValue = 'all';
        recipientNameValue = 'All Staff Broadcast';
      } else {
        recipientValue = activeChannel;
        const targetTherapist = users[activeChannel];
        recipientNameValue = targetTherapist ? targetTherapist.name : activeChannel;
      }
    } else {
      if (activeChannel === 'all') {
        recipientValue = 'all';
        recipientNameValue = 'All Staff';
      } else {
        recipientValue = 'admin';
        recipientNameValue = 'Main Admin (Zohaib Anwar)';
      }
    }

    const newMsg: ChatMessage = {
      id: `chat-${generateUUID().slice(0, 12)}`,
      senderUsername: currentUser.username,
      senderName: currentUser.name,
      senderRole: currentUser.role,
      senderDept: currentUser.dept || currentUser.title || (isAdmin ? 'Director' : 'Therapist'),
      recipient: recipientValue,
      recipientName: recipientNameValue,
      text: inputText.trim(),
      timestamp: now.toISOString(),
      timeFormatted,
      readBy: [currentUser.username],
      isUrgent,
    };

    setMessages((prev) => {
      const next = [...prev, newMsg];
      pushMessagesToServer(next, newMsg, currentUser.name);
      return next;
    });
    setInputText('');
    setIsUrgent(false);

    onShowToast(
      recipientValue === 'all'
        ? '📢 Broadcast message sent to all staff!'
        : `💬 Message sent to ${recipientNameValue}`,
      'success'
    );
  };

  // Canned quick replies
  const quickReplies = isAdmin
    ? ['Noted, thank you.', 'Please proceed.', 'Checked and approved.', 'Kindly share the session report.']
    : [
        'Assalam-o-Alaikum Sir, my next patient has arrived.',
        'Requesting 10 min break between sessions.',
        'Please check attendance adjustment request.',
        'Uploaded the progress report in Documents Hub.',
      ];

  // Theme styling
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const isWarmLinen = theme === 'warm-linen';
  const isObsidian = theme === 'obsidian';
  const isEmerald = theme === 'emerald';
  const isSapphire = theme === 'sapphire';
  const isAmethyst = theme === 'amethyst';
  const isNordic = theme === 'nordic';

  const containerBg = isWarmLinen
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

  const sidebarBg = isLight
    ? 'bg-slate-50 border-slate-200'
    : isEmerald
    ? 'bg-[#09221c] border-[#15463b]'
    : isSapphire
    ? 'bg-[#0c1433] border-indigo-950'
    : isAmethyst
    ? 'bg-[#170b28] border-purple-950'
    : isNordic
    ? 'bg-[#162233] border-slate-700/60'
    : 'bg-slate-950 border-slate-800';

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div
        className={`p-4 sm:p-5 rounded-2xl border shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${containerBg}`}
      >
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-md">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={`text-base sm:text-lg font-extrabold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                Live Staff Communications & Chat
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${
                  isLight
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live Online
              </span>
            </div>
            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'} mt-0.5`}>
              {isAdmin
                ? 'Send private messages directly to any therapist, or broadcast clinical announcements to all staff.'
                : 'Direct confidential line to Clinic Admin (Zohaib Anwar) and clinic broadcast announcements.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={toggleSound}
            title={soundEnabled ? 'Mute Message Chimes' : 'Enable Message Chimes'}
            className={`px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
              soundEnabled
                ? isLight
                  ? 'bg-cyan-50 border-cyan-200 text-cyan-800 hover:bg-cyan-100'
                  : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/25'
                : isLight
                ? 'bg-slate-100 border-slate-300 text-slate-600 hover:text-slate-900'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            {soundEnabled ? <Volume2 className={`w-3.5 h-3.5 ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`} /> : <BellOff className="w-3.5 h-3.5 text-slate-400" />}
            <span>{soundEnabled ? 'Chime ON' : 'Chime Muted'}</span>
          </button>
          <span className={`px-3 py-1.5 rounded-xl font-mono text-[11px] font-semibold border ${sidebarBg} ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
            {isAdmin ? 'Lead Admin (Zohaib)' : `Therapist: ${currentUser.name}`}
          </span>
        </div>
      </div>

      {/* Main Chat Layout: Channels Sidebar + Active Conversation */}
      <div className={`rounded-2xl border shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[580px] ${containerBg}`}>
        {/* Left Sidebar: Channels & Staff List */}
        <div className={`md:col-span-4 border-r flex flex-col ${sidebarBg}`}>
          {/* Channel Header */}
          <div className={`p-3.5 border-b space-y-2.5 ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                <Users className={`w-3.5 h-3.5 ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`} />
                Channels & Chats
              </span>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search messages..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`w-full border rounded-xl pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-cyan-500 ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                    : 'bg-black/20 border-slate-700/60 text-slate-200 placeholder:text-slate-500'
                }`}
              />
            </div>
          </div>

          {/* Channels List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {/* 1. Broadcast Channel (All Staff) */}
            <button
              type="button"
              onClick={() => setActiveChannel('all')}
              className={`w-full p-2.5 rounded-xl text-left flex items-center justify-between transition-all cursor-pointer ${
                activeChannel === 'all'
                  ? isLight
                    ? 'bg-cyan-50 border border-cyan-300 text-cyan-950 shadow-xs'
                    : 'bg-gradient-to-r from-cyan-600/30 to-blue-600/30 border border-cyan-500/40 text-cyan-200 shadow-sm'
                  : isLight
                  ? 'hover:bg-slate-200/70 text-slate-700'
                  : 'hover:bg-white/5 text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border font-bold ${
                  isLight ? 'bg-cyan-100 text-cyan-700 border-cyan-200' : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                }`}>
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">All Staff Broadcast</div>
                  <div className={`text-[10px] truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>General clinic announcements</div>
                </div>
              </div>
              {getUnreadCount('all') > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-600 text-white">
                  {getUnreadCount('all')}
                </span>
              )}
            </button>

            {/* 2. If Therapist: Direct Channel with Admin */}
            {!isAdmin && (
              <button
                type="button"
                onClick={() => setActiveChannel('admin')}
                className={`w-full p-2.5 rounded-xl text-left flex items-center justify-between transition-all cursor-pointer ${
                  activeChannel === 'admin'
                    ? isLight
                      ? 'bg-emerald-50 border border-emerald-300 text-emerald-950 shadow-xs'
                      : 'bg-gradient-to-r from-emerald-600/30 to-teal-600/30 border border-emerald-500/40 text-emerald-200 shadow-sm'
                    : isLight
                    ? 'hover:bg-slate-200/70 text-slate-700'
                    : 'hover:bg-white/5 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border font-bold ${
                    isLight ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  }`}>
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">Clinic Admin (Zohaib Anwar)</div>
                    <div className={`text-[10px] truncate ${isLight ? 'text-emerald-700' : 'text-emerald-400/90'}`}>Direct Private Line (Only Admin)</div>
                  </div>
                </div>
                {getUnreadCount('admin') > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                    {getUnreadCount('admin')}
                  </span>
                )}
              </button>
            )}

            {/* 3. If Admin: List of Individual Therapists for 1-on-1 Chats */}
            {isAdmin && (
              <div className="pt-2">
                <div className={`px-2 py-1 text-[10px] font-bold uppercase tracking-wider flex items-center justify-between ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  <span>Therapists (1-on-1 Private)</span>
                  <span className={`font-mono ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>{therapistList.length}</span>
                </div>
                {therapistList.map((therapist) => {
                  const unread = getUnreadCount(therapist.username);
                  const isSelected = activeChannel === therapist.username;

                  return (
                    <button
                      key={therapist.username}
                      type="button"
                      onClick={() => setActiveChannel(therapist.username)}
                      className={`w-full p-2.5 rounded-xl text-left flex items-center justify-between transition-all cursor-pointer ${
                        isSelected
                          ? isLight
                            ? 'bg-indigo-50 border border-indigo-300 text-indigo-950 shadow-xs'
                            : 'bg-gradient-to-r from-indigo-600/30 to-purple-600/30 border border-indigo-500/40 text-indigo-200 shadow-sm'
                          : isLight
                          ? 'hover:bg-slate-200/70 text-slate-700'
                          : 'hover:bg-white/5 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border font-bold text-xs ${
                          isLight ? 'bg-indigo-100 text-indigo-700 border-indigo-200' : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                        }`}>
                          {therapist.avatarInitials || therapist.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{therapist.name}</div>
                          <div className={`text-[10px] truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                            {therapist.dept || therapist.title || 'Therapist'}
                          </div>
                        </div>
                      </div>
                      {unread > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white">
                          {unread}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Area: Messages Thread & Input Field */}
        <div className={`md:col-span-8 flex flex-col h-[580px] ${isLight ? 'bg-white' : 'bg-black/10'}`}>
          {/* Thread Header */}
          <div className={`p-3.5 border-b flex items-center justify-between ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-black/20 border-slate-800'}`}>
            <div className="flex items-center gap-2.5">
              <div className={`p-2 rounded-lg border ${isLight ? 'bg-cyan-50 text-cyan-700 border-cyan-200' : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'}`}>
                {activeChannel === 'all' ? (
                  <Users className="w-4 h-4" />
                ) : (
                  <User className="w-4 h-4" />
                )}
              </div>
              <div>
                <h3 className={`text-xs sm:text-sm font-bold flex flex-wrap items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {activeChannel === 'all'
                    ? 'All Staff Broadcast Announcement'
                    : isAdmin
                    ? `Private Discussion: ${users[activeChannel]?.name || activeChannel}`
                    : 'Clinic Administration (Zohaib Anwar)'}
                  {activeChannel !== 'all' && (
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                      isLight ? 'bg-cyan-50 text-cyan-800 border-cyan-200' : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20'
                    }`}>
                      1-on-1 Confidential
                    </span>
                  )}
                </h3>
                <p className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {activeChannel === 'all'
                    ? 'Visible to all clinic therapists and administrators'
                    : isAdmin
                    ? `Only you (Admin) and ${users[activeChannel]?.name || activeChannel} can see these messages`
                    : 'Directly received by Zohaib Anwar (Lead Admin)'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={scrollToBottom}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200' : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
              title="Jump to latest"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {filteredMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500">
                <MessageSquare className="w-10 h-10 opacity-30 mb-2" />
                <p className={`text-xs font-semibold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>No messages in this channel yet</p>
                <p className="text-[11px] text-slate-500 max-w-xs mt-1">
                  Start the conversation below. Messages are saved securely and delivered in real-time.
                </p>
              </div>
            ) : (
              filteredMessages.map((msg) => {
                const isMine = msg.senderUsername === currentUser.username;
                const isMsgAdmin = msg.senderRole === 'admin';

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} max-w-[85%] ${
                      isMine ? 'ml-auto' : 'mr-auto'
                    }`}
                  >
                    {/* Sender Label */}
                    <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px]">
                      <span className={`font-bold ${
                        isMine
                          ? isLight ? 'text-cyan-700' : 'text-cyan-400'
                          : isLight ? 'text-slate-700' : 'text-slate-300'
                      }`}>
                        {isMine ? 'You' : msg.senderName}
                      </span>
                      {isMsgAdmin && (
                        <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                          isLight
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                        }`}>
                          Admin
                        </span>
                      )}
                      {msg.senderDept && (
                        <span className="text-[10px] text-slate-500">• {msg.senderDept}</span>
                      )}
                    </div>

                    {/* Bubble */}
                    <div
                      className={`p-3 rounded-2xl text-xs leading-relaxed shadow-sm border ${
                        isMine
                          ? 'bg-gradient-to-br from-cyan-600 to-blue-700 text-white border-cyan-500/40 rounded-tr-none'
                          : isMsgAdmin
                          ? isLight
                            ? 'bg-slate-100 text-slate-900 border-slate-300 rounded-tl-none'
                            : 'bg-slate-800 text-slate-100 border-slate-700 rounded-tl-none'
                          : isLight
                          ? 'bg-slate-50 text-slate-900 border-slate-200 rounded-tl-none'
                          : 'bg-slate-900 text-slate-200 border-slate-800 rounded-tl-none'
                      }`}
                    >
                      {msg.isUrgent && (
                        <div className={`flex items-center gap-1 text-[10px] font-bold mb-1 ${isMine || !isLight ? 'text-amber-300' : 'text-amber-700'}`}>
                          <AlertTriangle className="w-3 h-3 text-amber-500" />
                          <span>HIGH PRIORITY / URGENT</span>
                        </div>
                      )}
                      <p className="whitespace-pre-wrap select-text">{msg.text}</p>
                    </div>

                    {/* Timestamp & Read Status */}
                    <div className="flex items-center gap-1 mt-1 px-1 text-[10px] text-slate-500 font-mono">
                      <Clock className="w-2.5 h-2.5" />
                      <span>{msg.timeFormatted}</span>
                      {isMine && (
                        <CheckCheck className={`w-3 h-3 ml-1 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} title="Delivered" />
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Canned Replies Bar */}
          <div className={`px-3 py-1.5 border-t flex items-center gap-1.5 overflow-x-auto text-[11px] ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-black/20 border-slate-800'
          }`}>
            <span className="text-slate-500 font-semibold shrink-0 text-[10px]">Quick:</span>
            {quickReplies.map((reply, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setInputText(reply)}
                className={`px-2 py-0.5 rounded-lg text-[10px] whitespace-nowrap transition-colors border cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                    : 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/5'
                }`}
              >
                {reply}
              </button>
            ))}
          </div>

          {/* Message Input Box */}
          <form onSubmit={handleSendMessage} className={`p-3 border-t flex flex-col gap-2 ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-black/30 border-slate-800'
          }`}>
            <div className="flex items-center justify-between px-1">
              <label className={`flex items-center gap-1.5 text-[11px] cursor-pointer select-none ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                <input
                  type="checkbox"
                  checked={isUrgent}
                  onChange={(e) => setIsUrgent(e.target.checked)}
                  className="rounded text-amber-500 focus:ring-0"
                />
                <span className={isUrgent ? (isLight ? 'text-amber-700 font-bold' : 'text-amber-400 font-bold') : ''}>Mark as Urgent / Priority</span>
              </label>

              <span className="text-[10px] text-slate-500">
                Press Enter to send
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  activeChannel === 'all'
                    ? 'Write announcement to all staff members...'
                    : isAdmin
                    ? `Write private message to ${users[activeChannel]?.name || activeChannel}...`
                    : 'Ask a question to Clinic Director (Zohaib Anwar)...'
                }
                className={`flex-1 border rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-cyan-500 shadow-xs ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                    : 'bg-slate-950 border-slate-700/80 text-white placeholder:text-slate-500'
                }`}
              />

              <button
                type="submit"
                disabled={!inputText.trim()}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-md cursor-pointer shrink-0 ${
                  inputText.trim()
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-cyan-900/30'
                    : isLight
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
