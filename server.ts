import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '15mb' }));

// Set up server-side data persistence folder
const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'clinic_data.json');

if (!fs.existsSync(DATA_DIR)) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (err) {
    console.error('Failed to create data directory:', err);
  }
}

interface ClinicStore {
  schedules: any;
  users: any;
  attendanceLogs: any[];
  patientAttendance: Record<string, any>;
  auditLogs: any[];
  messages: any[];
  documents: any[];
  waitlist: any[];
  receipts: any[];
  clientProfiles: Record<string, any>;
  announcements: any[];
  lastUpdated: string;
  lastModifiedBy?: string;
}

// In-memory store cached from disk
let memoryStore: ClinicStore = {
  schedules: null,
  users: null,
  attendanceLogs: [],
  patientAttendance: {},
  auditLogs: [],
  messages: [],
  documents: [],
  waitlist: [],
  receipts: [],
  clientProfiles: {},
  announcements: [],
  lastUpdated: new Date().toISOString(),
  lastModifiedBy: 'System',
};

function sanitizeSchedules(raw: any): Record<string, any> | null {
  let curr = raw;
  while (curr && typeof curr === 'object' && 'schedules' in curr && typeof curr.schedules === 'object' && curr.schedules !== null) {
    curr = curr.schedules;
  }
  if (!curr || typeof curr !== 'object' || Array.isArray(curr)) return null;
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(curr)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const sched = v as any;
      if (Array.isArray(sched.slots) || typeof sched.title === 'string' || typeof sched.key === 'string') {
        const cleanK = k.trim();
        const title = String(sched.title || '').trim();
        const dept = String(sched.department || '').trim();
        const schedK = String(sched.key || '').trim();
        if (
          /^GR[-_]?\d+$/i.test(cleanK) ||
          /^GR[-_]?\d+$/i.test(schedK) ||
          /\(parent\)/i.test(title) ||
          /parent\s*portal/i.test(title) ||
          /parent\s*portal/i.test(dept)
        ) {
          continue;
        }
        clean[k] = sched;
      }
    }
  }
  return Object.keys(clean).length > 0 ? clean : null;
}

function sanitizeUsers(raw: any): Record<string, any> | null {
  let curr = raw;
  while (curr && typeof curr === 'object' && 'users' in curr && typeof curr.users === 'object' && curr.users !== null) {
    curr = curr.users;
  }
  if (!curr || typeof curr !== 'object' || Array.isArray(curr)) return null;
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(curr)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const user = v as any;
      if (user.role && user.name) {
        clean[k] = user;
      }
    }
  }
  return Object.keys(clean).length > 0 ? clean : null;
}

// Try loading existing server database
if (fs.existsSync(DATA_FILE)) {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    const cleanS = sanitizeSchedules(parsed.schedules);
    const cleanU = sanitizeUsers(parsed.users);
    memoryStore = {
      ...memoryStore,
      ...parsed,
      schedules: cleanS || parsed.schedules,
      users: cleanU || parsed.users,
      patientAttendance: parsed.patientAttendance || {},
      auditLogs: parsed.auditLogs || [],
      waitlist: parsed.waitlist || [],
      receipts: parsed.receipts || [],
      clientProfiles: parsed.clientProfiles || {},
      announcements: parsed.announcements || [],
    };
    console.log('[Server] Loaded persisted clinic data from disk.');
  } catch (e) {
    console.warn('[Server] Could not parse existing clinic_data.json, starting fresh.', e);
  }
}

function persistStore() {
  try {
    memoryStore.lastUpdated = new Date().toISOString();
    // Cap auditLogs to latest 1000 items
    if (memoryStore.auditLogs && memoryStore.auditLogs.length > 1000) {
      memoryStore.auditLogs = memoryStore.auditLogs.slice(-1000);
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(memoryStore, null, 2), 'utf-8');
  } catch (err) {
    console.error('[Server] Failed to write clinic_data.json to disk:', err);
  }
}

// Real-Time Server-Sent Events (SSE) Client Pool
const sseClients = new Set<Response>();

function broadcastSSE(type: string, data: any) {
  const payload = JSON.stringify({ type, timestamp: new Date().toISOString(), data });
  const message = `data: ${payload}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(message);
    } catch (e) {
      sseClients.delete(client);
    }
  }
}

// Periodic keep-alive ping for SSE through proxies
setInterval(() => {
  for (const client of sseClients) {
    try {
      client.write(`: ping\n\n`);
    } catch (e) {
      sseClients.delete(client);
    }
  }
}, 15000);

// ==========================================
// API ROUTES
// ==========================================

// Health check
app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    connectedClients: sseClients.size,
    lastUpdated: memoryStore.lastUpdated,
  });
});

// SSE Stream endpoint
app.get('/api/events', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  // Send initial connection state
  res.write(
    `data: ${JSON.stringify({
      type: 'connected',
      message: 'Therapy Hub Real-Time Online Stream Connected',
      lastUpdated: memoryStore.lastUpdated,
    })}\n\n`
  );

  sseClients.add(res);

  req.on('close', () => {
    sseClients.delete(res);
  });
});

// Get clinic data
app.get('/api/clinic-data', (req: Request, res: Response) => {
  res.json({
    schedules: memoryStore.schedules,
    users: memoryStore.users,
    attendanceLogs: memoryStore.attendanceLogs,
    patientAttendance: memoryStore.patientAttendance,
    auditLogs: memoryStore.auditLogs,
    messages: memoryStore.messages,
    documents: memoryStore.documents,
    waitlist: memoryStore.waitlist,
    receipts: memoryStore.receipts || [],
    clientProfiles: memoryStore.clientProfiles || {},
    announcements: memoryStore.announcements || [],
    lastUpdated: memoryStore.lastUpdated,
    lastModifiedBy: memoryStore.lastModifiedBy,
  });
});

// Update Staff Attendance Logs (Check-In, Check-Out, Corrections)
app.post('/api/attendance', (req: Request, res: Response) => {
  const { attendanceLogs, modifiedBy } = req.body;
  if (Array.isArray(attendanceLogs)) {
    memoryStore.attendanceLogs = attendanceLogs;
    if (modifiedBy) memoryStore.lastModifiedBy = modifiedBy;
    persistStore();
    broadcastSSE('attendance_updated', {
      attendanceLogs: memoryStore.attendanceLogs,
      modifiedBy: memoryStore.lastModifiedBy,
    });
    return res.json({ success: true, count: attendanceLogs.length });
  }
  res.status(400).json({ error: 'Invalid attendanceLogs payload' });
});

// Update Live Chat Messages (Broadcast / Direct Messages)
app.post('/api/messages', (req: Request, res: Response) => {
  const { messages, newMessage, modifiedBy } = req.body;
  if (Array.isArray(messages)) {
    memoryStore.messages = messages;
  } else if (newMessage && typeof newMessage === 'object') {
    memoryStore.messages = [...(memoryStore.messages || []), newMessage];
  }
  if (modifiedBy) memoryStore.lastModifiedBy = modifiedBy;
  persistStore();
  broadcastSSE('messages_updated', {
    messages: memoryStore.messages,
    newMessage,
    modifiedBy: memoryStore.lastModifiedBy,
  });
  res.json({ success: true, count: (memoryStore.messages || []).length });
});

// Update Files & Documents Hub
app.get('/api/documents', (req: Request, res: Response) => {
  res.json({ documents: memoryStore.documents || [] });
});

app.post('/api/documents', (req: Request, res: Response) => {
  const { documents, newDocument, deletedDocId, modifiedBy } = req.body;
  if (Array.isArray(documents)) {
    memoryStore.documents = documents;
  } else if (newDocument && typeof newDocument === 'object') {
    memoryStore.documents = [newDocument, ...(memoryStore.documents || [])];
  } else if (deletedDocId) {
    memoryStore.documents = (memoryStore.documents || []).filter((d: any) => d.id !== deletedDocId);
  }
  if (modifiedBy) memoryStore.lastModifiedBy = modifiedBy;
  persistStore();
  broadcastSSE('documents_updated', {
    documents: memoryStore.documents,
    modifiedBy: memoryStore.lastModifiedBy,
  });
  res.json({ success: true, count: (memoryStore.documents || []).length });
});

// Update Patient Waitlist
app.get('/api/waitlist', (req: Request, res: Response) => {
  res.json({ waitlist: memoryStore.waitlist || [] });
});

app.post('/api/waitlist', (req: Request, res: Response) => {
  const { waitlist, auditEntry, modifiedBy } = req.body;
  if (Array.isArray(waitlist)) {
    memoryStore.waitlist = waitlist;
    if (modifiedBy) memoryStore.lastModifiedBy = modifiedBy;
    if (auditEntry && typeof auditEntry === 'object') {
      memoryStore.auditLogs.unshift(auditEntry);
    }
    persistStore();
    broadcastSSE('waitlist_updated', {
      waitlist: memoryStore.waitlist,
      auditEntry,
      modifiedBy: memoryStore.lastModifiedBy,
    });
    return res.json({ success: true, count: memoryStore.waitlist.length });
  }
  res.status(400).json({ error: 'Invalid waitlist payload' });
});

// Update Schedules (Triggered by Admin/Staff)
app.post('/api/schedules', (req: Request, res: Response) => {
  const { schedules, auditEntry, modifiedBy, deletedKey } = req.body;
  const cleaned = sanitizeSchedules(schedules);
  if (!cleaned) {
    return res.status(400).json({ error: 'Invalid schedules payload' });
  }

  if (deletedKey) {
    delete cleaned[deletedKey];
    if (memoryStore.schedules && memoryStore.schedules[deletedKey]) {
      delete memoryStore.schedules[deletedKey];
    }
  }

  memoryStore.schedules = cleaned;
  if (modifiedBy) memoryStore.lastModifiedBy = modifiedBy;
  if (auditEntry && typeof auditEntry === 'object') {
    memoryStore.auditLogs.unshift(auditEntry);
  }
  persistStore();

  // Broadcast to all connected clients in milliseconds
  broadcastSSE('schedules_updated', {
    schedules: cleaned,
    auditEntry,
    modifiedBy: memoryStore.lastModifiedBy,
  });

  res.json({ success: true, lastUpdated: memoryStore.lastUpdated });
});

// Update Patient Attendance Records (Marked/Added/Removed by Admin or Staff)
app.post('/api/patient-attendance', (req: Request, res: Response) => {
  const { patientAttendance, auditEntry, modifiedBy } = req.body;
  if (!patientAttendance || typeof patientAttendance !== 'object') {
    return res.status(400).json({ error: 'Invalid patientAttendance payload' });
  }

  memoryStore.patientAttendance = patientAttendance;
  if (modifiedBy) memoryStore.lastModifiedBy = modifiedBy;
  if (auditEntry && typeof auditEntry === 'object') {
    memoryStore.auditLogs.unshift(auditEntry);
  }
  persistStore();

  // Broadcast to all connected clients
  broadcastSSE('patient_attendance_updated', {
    patientAttendance,
    auditEntry,
    modifiedBy: memoryStore.lastModifiedBy,
  });

  res.json({ success: true, lastUpdated: memoryStore.lastUpdated });
});

// Add Audit Log
app.post('/api/audit-logs', (req: Request, res: Response) => {
  const { auditEntry } = req.body;
  if (!auditEntry || typeof auditEntry !== 'object') {
    return res.status(400).json({ error: 'Invalid auditEntry payload' });
  }

  memoryStore.auditLogs.unshift(auditEntry);
  persistStore();

  broadcastSSE('audit_log_updated', auditEntry);

  res.json({ success: true, lastUpdated: memoryStore.lastUpdated });
});

// Update Users / Profiles
app.post('/api/users', (req: Request, res: Response) => {
  const { users, auditEntry, modifiedBy, deletedUsername } = req.body;
  const cleaned = sanitizeUsers(users);
  if (!cleaned) {
    return res.status(400).json({ error: 'Invalid users payload' });
  }

  if (deletedUsername) {
    delete cleaned[deletedUsername];
    if (memoryStore.users && memoryStore.users[deletedUsername]) {
      delete memoryStore.users[deletedUsername];
    }
  }

  memoryStore.users = cleaned;
  if (modifiedBy) memoryStore.lastModifiedBy = modifiedBy;
  if (auditEntry && typeof auditEntry === 'object') {
    memoryStore.auditLogs.unshift(auditEntry);
  }
  persistStore();

  // Broadcast to all connected clients
  broadcastSSE('users_updated', {
    users: cleaned,
    auditEntry,
    modifiedBy: memoryStore.lastModifiedBy,
  });

  res.json({ success: true, lastUpdated: memoryStore.lastUpdated });
});

// Update Receipts (GRN-linked)
app.get('/api/receipts', (_req: Request, res: Response) => {
  res.json({ receipts: memoryStore.receipts || [] });
});

app.post('/api/receipts', (req: Request, res: Response) => {
  const { receipts, clientProfiles, auditEntry, modifiedBy } = req.body;
  if (!Array.isArray(receipts)) {
    return res.status(400).json({ error: 'Invalid receipts payload' });
  }
  memoryStore.receipts = receipts;
  if (clientProfiles && typeof clientProfiles === 'object') {
    memoryStore.clientProfiles = clientProfiles;
  }
  if (modifiedBy) memoryStore.lastModifiedBy = modifiedBy;
  if (auditEntry && typeof auditEntry === 'object') {
    memoryStore.auditLogs.unshift(auditEntry);
  }
  persistStore();
  broadcastSSE('receipts_updated', {
    receipts: memoryStore.receipts,
    clientProfiles: memoryStore.clientProfiles,
    modifiedBy: memoryStore.lastModifiedBy,
  });
  res.json({ success: true, count: memoryStore.receipts.length });
});

// Update Client Profiles (Keyed by GRN)
app.post('/api/client-profiles', (req: Request, res: Response) => {
  const { clientProfiles, modifiedBy } = req.body;
  if (!clientProfiles || typeof clientProfiles !== 'object') {
    return res.status(400).json({ error: 'Invalid clientProfiles payload' });
  }
  memoryStore.clientProfiles = clientProfiles;
  if (modifiedBy) memoryStore.lastModifiedBy = modifiedBy;
  persistStore();
  broadcastSSE('client_profiles_updated', {
    clientProfiles: memoryStore.clientProfiles,
    modifiedBy: memoryStore.lastModifiedBy,
  });
  res.json({ success: true, lastUpdated: memoryStore.lastUpdated });
});

// Announcements (Parent Portal Notice Board)
app.get('/api/announcements', (_req: Request, res: Response) => {
  res.json({ announcements: memoryStore.announcements || [] });
});

app.post('/api/announcements', (req: Request, res: Response) => {
  const { announcements, modifiedBy } = req.body;
  if (!Array.isArray(announcements)) {
    return res.status(400).json({ error: 'Invalid announcements payload' });
  }
  memoryStore.announcements = announcements;
  if (modifiedBy) memoryStore.lastModifiedBy = modifiedBy;
  persistStore();
  broadcastSSE('announcements_updated', {
    announcements: memoryStore.announcements,
    modifiedBy: memoryStore.lastModifiedBy,
  });
  res.json({ success: true, count: memoryStore.announcements.length });
});

// Full Sync endpoint (Schedules + Users + Patient Attendance + Audit Logs + Waitlist + Receipts + Announcements)
app.post('/api/sync', (req: Request, res: Response) => {
  const {
    schedules,
    users,
    attendanceLogs,
    patientAttendance,
    auditLogs,
    waitlist,
    receipts,
    clientProfiles,
    announcements,
    modifiedBy,
  } = req.body;

  let changed = false;
  if (schedules && typeof schedules === 'object') {
    const cleanS = sanitizeSchedules(schedules);
    if (cleanS) {
      memoryStore.schedules = cleanS;
      changed = true;
    }
  }
  if (users && typeof users === 'object') {
    const cleanU = sanitizeUsers(users);
    if (cleanU) {
      memoryStore.users = cleanU;
      changed = true;
    }
  }
  if (patientAttendance && typeof patientAttendance === 'object') {
    memoryStore.patientAttendance = patientAttendance;
    changed = true;
  }
  if (Array.isArray(attendanceLogs)) {
    memoryStore.attendanceLogs = attendanceLogs;
    changed = true;
  }
  if (Array.isArray(auditLogs)) {
    memoryStore.auditLogs = auditLogs;
    changed = true;
  }
  if (Array.isArray(waitlist)) {
    memoryStore.waitlist = waitlist;
    changed = true;
  }
  if (Array.isArray(receipts)) {
    memoryStore.receipts = receipts;
    changed = true;
  }
  if (clientProfiles && typeof clientProfiles === 'object') {
    memoryStore.clientProfiles = clientProfiles;
    changed = true;
  }
  if (Array.isArray(announcements)) {
    memoryStore.announcements = announcements;
    changed = true;
  }
  if (modifiedBy) {
    memoryStore.lastModifiedBy = modifiedBy;
  }

  if (changed) {
    persistStore();
    broadcastSSE('sync_updated', {
      schedules: memoryStore.schedules,
      users: memoryStore.users,
      attendanceLogs: memoryStore.attendanceLogs,
      patientAttendance: memoryStore.patientAttendance,
      auditLogs: memoryStore.auditLogs,
      waitlist: memoryStore.waitlist,
      receipts: memoryStore.receipts,
      clientProfiles: memoryStore.clientProfiles,
      announcements: memoryStore.announcements,
      modifiedBy: memoryStore.lastModifiedBy,
    });
  }

  res.json({
    success: true,
    lastUpdated: memoryStore.lastUpdated,
  });
});

// ==========================================
// VITE & STATIC SERVING
// ==========================================
async function startServer() {
  const distPath = path.join(process.cwd(), 'dist');
  const indexHtmlPath = path.join(distPath, 'index.html');

  if (process.env.NODE_ENV === 'production' && fs.existsSync(indexHtmlPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(indexHtmlPath);
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Therapy Hub] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
