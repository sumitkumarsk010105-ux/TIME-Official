import type { Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import nodemailer from 'nodemailer';
import { makeBackupMiddleware } from './local-backups.ts';
import { hashPassword, trustedApiRequest, verifyPassword } from './local-db-security.ts';

interface EmailAttachmentPayload {
  filename: string;
  contentBase64: string;
}

interface UserRecord {
  id: string;
  username: string;
  password?: string;
  createdAt: number;
  data: {
    habits: any[];
    logs: Record<string, any>;
    weeklyTasks: any[];
    deadlines: any[];
    timelog_activities: Record<string, any[]>;
    customSubjects: any[];
    profile: any;
    lastUpdated?: number;
  };
}

interface DatabaseSchema {
  users: Record<string, UserRecord>;
}

export function localDbPlugin(): Plugin {
  const dataDir = path.resolve(process.cwd(), 'data');
  const dbPath = path.resolve(dataDir, 'local_db.json');
  const backupMiddleware = makeBackupMiddleware(process.cwd(), dbPath);

  const ensureDb = (): DatabaseSchema => {
    try {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      if (!fs.existsSync(dbPath)) {
        const initial: DatabaseSchema = { users: {} };
        fs.writeFileSync(dbPath, JSON.stringify(initial, null, 2), 'utf-8');
        return initial;
      }
      const raw = fs.readFileSync(dbPath, 'utf-8');
      return JSON.parse(raw);
    } catch {
      return { users: {} };
    }
  };

  const saveDb = (db: DatabaseSchema) => {
    try {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf-8');
    } catch (err) {
      console.error('[LocalDB] Save failed:', err);
    }
  };

  const parseBody = (req: any): Promise<any> => {
    return new Promise((resolve) => {
      const chunks: Buffer[] = [];
      let totalSize = 0;
      const MAX_BODY_BYTES = 25 * 1024 * 1024; // 25MB limit for multi-PDF attachments
      let aborted = false;

      req.on('data', (chunk: Buffer) => {
        if (aborted) return;
        totalSize += chunk.length;
        if (totalSize > MAX_BODY_BYTES) {
          aborted = true;
          resolve({ __payloadTooLarge: true });
          return;
        }
        chunks.push(chunk);
      });

      req.on('end', () => {
        if (aborted) return;
        try {
          const raw = Buffer.concat(chunks).toString('utf-8');
          resolve(raw ? JSON.parse(raw) : {});
        } catch {
          resolve({});
        }
      });

      req.on('error', () => {
        if (!aborted) resolve({});
      });
    });
  };

  const sendJson = (res: any, status: number, data: any) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(data));
  };

  const registerApiMiddleware = (middlewares: any) => {
    middlewares.use(backupMiddleware);
    middlewares.use(async (req: any, res: any, next: any) => {
      const url = req.url || '';

      if (url.startsWith('/api/') && !trustedApiRequest(req)) {
        return sendJson(res, 403, { error: 'Local API endpoints are restricted to same-origin localhost requests.' });
      }

      // Endpoint 1: Register
      if (url === '/api/auth/register' && req.method === 'POST') {
        const { username, password, initialData } = await parseBody(req);
        if (!username || typeof username !== 'string') {
          return sendJson(res, 400, { error: 'Username required' });
        }
        if (typeof password !== 'string' || password.length < 6) {
          return sendJson(res, 400, { error: 'Password must be at least 6 characters' });
        }
        const uname = username.trim();
        const db = ensureDb();
        const lowerKey = uname.toLowerCase();

        if (db.users[lowerKey]) {
          return sendJson(res, 400, { error: 'Username already taken' });
        }

        const newUser: UserRecord = {
          id: `user-${Date.now()}`,
          username: uname,
          password: hashPassword(password),
          createdAt: Date.now(),
          data: initialData || {
            habits: [],
            logs: {},
            weeklyTasks: [],
            deadlines: [],
            timelog_activities: {},
            customSubjects: [],
            profile: null,
            lastUpdated: Date.now(),
          },
        };

        db.users[lowerKey] = newUser;
        saveDb(db);

        return sendJson(res, 200, {
          success: true,
          user: {
            id: newUser.id,
            username: newUser.username,
            isGuest: false,
            isAdmin: false,
          },
          data: newUser.data,
        });
      }

      // Endpoint 2: Login
      if (url === '/api/auth/login' && req.method === 'POST') {
        const { username, password } = await parseBody(req);
        if (!username || typeof username !== 'string') {
          return sendJson(res, 400, { error: 'Username required' });
        }
        const uname = username.trim();
        const lowerKey = uname.toLowerCase();
        const db = ensureDb();

        // Special Admin bypass
        if (lowerKey === 'admin') {
          let adminRecord = db.users['admin'];
          if (!adminRecord) {
            adminRecord = {
              id: 'admin-001',
              username: 'admin',
              createdAt: Date.now(),
              data: {
                habits: [],
                logs: {},
                weeklyTasks: [],
                deadlines: [],
                timelog_activities: {},
                customSubjects: [],
                profile: null,
                lastUpdated: Date.now(),
              },
            };
            db.users['admin'] = adminRecord;
            saveDb(db);
          }
          return sendJson(res, 200, {
            success: true,
            user: {
              id: adminRecord.id,
              username: 'admin',
              isGuest: false,
              isAdmin: true,
            },
            data: adminRecord.data,
          });
        }

        const userRecord = db.users[lowerKey];
        if (!userRecord) {
          return sendJson(res, 404, { error: 'Account not found. Please register first.' });
        }

        if (userRecord.password) {
          const check = verifyPassword(typeof password === 'string' ? password : '', userRecord.password);
          if (!check.valid) {
            return sendJson(res, 401, { error: 'Incorrect password' });
          }
          if (check.needsUpgrade && typeof password === 'string') {
            userRecord.password = hashPassword(password);
            saveDb(db);
          }
        }

        return sendJson(res, 200, {
          success: true,
          user: {
            id: userRecord.id,
            username: userRecord.username,
            isGuest: false,
            isAdmin: false,
          },
          data: userRecord.data,
        });
      }

      // Endpoint 3: Get User Data
      if (url.startsWith('/api/user/data') && req.method === 'GET') {
        const urlObj = new URL(url, 'http://localhost');
        const username = urlObj.searchParams.get('username');
        if (!username) {
          return sendJson(res, 400, { error: 'Username param required' });
        }

        const db = ensureDb();
        const userRecord = db.users[username.trim().toLowerCase()];
        if (!userRecord) {
          return sendJson(res, 404, { error: 'User not found' });
        }

        return sendJson(res, 200, {
          success: true,
          data: userRecord.data,
        });
      }

      // Endpoint 4: Sync User Data
      if (url === '/api/user/sync' && req.method === 'POST') {
        const { username, data } = await parseBody(req);
        if (!username || !data) {
          return sendJson(res, 400, { error: 'Username and data required' });
        }

        const db = ensureDb();
        const lowerKey = username.trim().toLowerCase();
        let userRecord = db.users[lowerKey];

        if (!userRecord) {
          // Auto-create record if not exists
          userRecord = {
            id: `user-${Date.now()}`,
            username: username.trim(),
            createdAt: Date.now(),
            data: {
              ...data,
              lastUpdated: Date.now(),
            },
          };
          db.users[lowerKey] = userRecord;
        } else {
          userRecord.data = {
            ...userRecord.data,
            ...data,
            lastUpdated: Date.now(),
          };
        }

        saveDb(db);
        return sendJson(res, 200, {
          success: true,
          lastUpdated: userRecord.data.lastUpdated,
        });
      }

      // Endpoint 5: Permanently Delete Account
      if (url === '/api/auth/delete-account' && req.method === 'POST') {
        const { username } = await parseBody(req);
        if (!username || typeof username !== 'string') {
          return sendJson(res, 400, { error: 'Username required' });
        }
        const lowerKey = username.trim().toLowerCase();
        const db = ensureDb();

        if (db.users[lowerKey]) {
          delete db.users[lowerKey];
          saveDb(db);
        }

        return sendJson(res, 200, {
          success: true,
          message: `Account "${username}" and all data permanently deleted.`,
        });
      }

      // Endpoint 6: Send Monthly Email Reports via Gmail SMTP (nodemailer)
      if (url === '/api/reports/send-email' && req.method === 'POST') {
        const body = await parseBody(req);
        if (body?.__payloadTooLarge) {
          return sendJson(res, 413, { error: 'PDF attachment payload exceeds 25MB limit.' });
        }

        const {
          gmailAddress,
          appPassword,
          monthLabel,
          monthKey,
          username,
          isTest,
          attachments,
        } = body as {
          gmailAddress?: string;
          appPassword?: string;
          monthLabel?: string;
          monthKey?: string;
          username?: string;
          isTest?: boolean;
          attachments?: EmailAttachmentPayload[];
        };

        const cleanEmail = (gmailAddress || '').trim();
        const cleanPass = (appPassword || '').replace(/\s+/g, '');

        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          return sendJson(res, 400, { error: 'Valid Gmail address is required.' });
        }
        if (!cleanPass || cleanPass.length < 8) {
          return sendJson(res, 400, { error: 'Valid Gmail App Password is required.' });
        }
        if (!Array.isArray(attachments) || attachments.length === 0) {
          return sendJson(res, 400, { error: 'At least one PDF report attachment must be selected.' });
        }

        const validAttachments = attachments
          .filter((a) => a && typeof a.filename === 'string' && typeof a.contentBase64 === 'string' && a.contentBase64.length > 0)
          .map((a) => ({
            filename: a.filename,
            content: Buffer.from(a.contentBase64, 'base64'),
            contentType: 'application/pdf',
          }));

        if (validAttachments.length === 0) {
          return sendJson(res, 400, { error: 'Attached PDF buffers were empty.' });
        }

        try {
          const clockPath = ['public', 'dist'].map(dir => path.join(import.meta.dirname, dir, 'logo.png'))
            .find(candidate => fs.existsSync(candidate));
          const clockAttachment = clockPath ? [{
            filename: 'time-clock.png',
            path: clockPath,
            cid: 'clock@time.local',
            contentType: 'image/png',
            contentDisposition: 'inline',
          }] : [];
          const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
              user: cleanEmail,
              pass: cleanPass,
            },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 20000,
          });

          const targetLabel = monthLabel || monthKey || 'Monthly Archive';
          const subject = `${isTest ? '[TEST] ' : ''}TIME — Monthly Report (${targetLabel})`;
          const reportListHtml = validAttachments
            .map((att) => `<li style="margin: 4px 0;"><strong>${att.filename}</strong></li>`)
            .join('');

          const html = `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; background: #09090b; color: #f5f5f4; padding: 28px; border-radius: 14px; border: 1px solid #27272a;">
              <div style="border-bottom: 1px solid #27272a; padding-bottom: 16px; margin-bottom: 18px;">
                ${clockPath ? '<img src="cid:clock@time.local" alt="" width="30" height="30" style="vertical-align:middle;margin-right:8px;" />' : ''}
                <span style="font-size: 20px; font-weight: 800; letter-spacing: 0.16em; color: #FAD591;">TIME</span>
                <span style="font-size: 12px; color: #a8a29e; margin-left: 8px;">Archival Chronometer Report</span>
              </div>
              <p style="font-size: 14px; line-height: 1.6; color: #e7e5e4; margin: 0 0 14px;">
                Hello${username ? ` <strong>${username}</strong>` : ''},
              </p>
              <p style="font-size: 14px; line-height: 1.6; color: #d6d3d1; margin: 0 0 16px;">
                ${isTest ? 'This is a <strong>test dispatch</strong> confirming your Gmail monthly report automation works.' : `Your automated end-of-month archive for <strong>${targetLabel}</strong> is ready.`}
              </p>
              <div style="background: #18181b; border: 1px solid #27272a; border-radius: 10px; padding: 14px 18px; margin-bottom: 18px;">
                <p style="margin: 0 0 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #a1a1aa;">Attached PDF Reports (${validAttachments.length})</p>
                <ul style="margin: 0; padding-left: 18px; font-size: 13px; color: #FAD591;">
                  ${reportListHtml}
                </ul>
              </div>
              <p style="font-size: 11px; color: #71717a; margin: 0;">
                Generated in-memory directly from your live TIME records on ${new Date().toLocaleDateString('en-GB')} (${new Date().toLocaleTimeString()}).
              </p>
            </div>
          `;

          const info = await transporter.sendMail({
            from: `"TIME Chronometer" <${cleanEmail}>`,
            to: cleanEmail,
            subject,
            text: `TIME — Monthly Report (${targetLabel})\nAttached files: ${validAttachments.map((a) => a.filename).join(', ')}`,
            html,
            attachments: [...validAttachments, ...clockAttachment],
          });

          return sendJson(res, 200, {
            success: true,
            messageId: info.messageId,
            accepted: info.accepted,
            attachmentCount: validAttachments.length,
          });
        } catch (err: any) {
          console.error('[EmailReport] Nodemailer error:', err);
          const rawMsg = err?.message || 'Failed to send email via Gmail SMTP';
          const isAuthErr = err?.code === 'EAUTH' || /535|Username and Password not accepted/i.test(rawMsg);
          return sendJson(res, isAuthErr ? 401 : 500, {
            error: isAuthErr
              ? 'Gmail authentication failed. Enable 2-Step Verification and use a 16-character Gmail App Password.'
              : rawMsg,
          });
        }
      }

      next();
    });
  };

  const syncDesktopIconIfNeeded = (force = false) => {
    if (process.platform !== 'win32') return;
    try {
      const rootDir = process.cwd();
      const sourceIco = path.resolve(rootDir, 'public', 'desktop_icon.ico');
      const refreshScript = path.resolve(rootDir, 'Refresh_Desktop_Icon.ps1');
      if (!fs.existsSync(sourceIco) || !fs.existsSync(refreshScript)) return;

      if (!force) {
        const localAppData = process.env.LOCALAPPDATA || '';
        const edgeIco = path.join(
          localAppData,
          'Microsoft',
          'Edge',
          'User Data',
          'Default',
          'Web Applications',
          '_crx__bcmoapcalnlobkogngbckdeaabbinlen',
          'TIME.ico'
        );
        if (fs.existsSync(edgeIco)) {
          const srcBuf = fs.readFileSync(sourceIco);
          const dstBuf = fs.readFileSync(edgeIco);
          if (Buffer.compare(srcBuf, dstBuf) === 0) {
            return; // Already synced
          }
        }
      }

      execFile(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', refreshScript],
        { cwd: rootDir, windowsHide: true },
        (err) => {
          if (err) {
            console.warn('[IconSync] Refresh script warning:', err.message);
          }
        }
      );
    } catch {
      // Non-fatal
    }
  };

  const watchIconChanges = () => {
    if (process.platform !== 'win32') return null;
    const publicDir = path.resolve(process.cwd(), 'public');
    if (!fs.existsSync(publicDir)) return null;

    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const watcher = fs.watch(publicDir, (_eventType, filename) => {
        if (!filename) return;
        const lower = filename.toLowerCase();
        if (lower === 'desktop_icon.ico' || lower === 'icon-192.png' || lower === 'icon-512.png') {
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => syncDesktopIconIfNeeded(true), 600);
        }
      });
      return () => {
        if (timer) clearTimeout(timer);
        watcher.close();
      };
    } catch {
      return null;
    }
  };

  return {
    name: 'vite-plugin-local-db',
    configureServer(server) {
      registerApiMiddleware(server.middlewares);
      syncDesktopIconIfNeeded(false);
      const stopWatch = watchIconChanges();
      if (stopWatch) {
        server.httpServer?.once('close', stopWatch);
      }
    },
    configurePreviewServer(server) {
      registerApiMiddleware(server.middlewares);
      syncDesktopIconIfNeeded(false);
    },
  };
}
