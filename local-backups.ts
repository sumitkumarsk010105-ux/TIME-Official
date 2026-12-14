import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isBrowserBackup, isRecord } from './src/utils/backupSchema.ts';
import type { BrowserBackup } from './src/utils/backupSchema.ts';

const limit = 128 * 1024 * 1024;
const backupName = /^TIME-(daily|manual|safety)-(\d{4}-\d{2}-\d{2})-(\d{13})-([a-f0-9-]{36})\.timebackup$/;
type BackupKind = 'daily' | 'manual' | 'safety';
interface BackupArchive {
  version: 1;
  browser: BrowserBackup;
  database: string | null;
}

interface BackupSettings {
  location: string;
  retention: number;
}

function trustedLocalRequest(request: IncomingMessage): boolean {
  const { host, origin } = request.headers;
  return Boolean(host && /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(host)
    && origin === `http://${host}` && request.headers['sec-fetch-site'] === 'same-origin'
    && request.headers['content-type']?.split(';')[0] === 'application/json');
}

function protect(bytes: Buffer, decrypt = false): Promise<Buffer> {
  const operation = decrypt ? 'Unprotect' : 'Protect';
  const command = `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; `
    + `$source=[Convert]::FromBase64String([Console]::In.ReadToEnd()); `
    + `$result=[Security.Cryptography.ProtectedData]::${operation}($source,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); `
    + '[Console]::Out.Write([Convert]::ToBase64String($result))';
  return new Promise((resolve, reject) => {
    const executable = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const child = spawn(executable, ['-NoProfile', '-NonInteractive', '-Command', command], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    const chunks: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stdin.on('error', reject);
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(Buffer.from(Buffer.concat(chunks).toString('ascii'), 'base64'));
      else reject(new Error('Windows could not verify or decrypt the backup for this account.'));
    });
    child.stdin.end(bytes.toString('base64'));
  });
}

function writeAtomic(file: string, contents: string | Buffer) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temporary, contents, { mode: 0o600, flag: 'wx', flush: true });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function verifyDatabase(contents: unknown): contents is string | null {
  if (contents === null) return true;
  if (typeof contents !== 'string') return false;
  const db: unknown = JSON.parse(contents);
  return isRecord(db) && isRecord(db.users);
}

async function requestBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new Error('Backup exceeds the 128 MB size limit.');
    chunks.push(chunk);
  }
  const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!isRecord(value)) throw new Error('Invalid backup request.');
  return value;
}

export function makeBackupMiddleware(projectRoot: string, databasePath: string) {
  const applicationData = path.join(process.env.LOCALAPPDATA || os.homedir(), 'TIME');
  const settingsPath = path.join(applicationData, 'local-backup-settings.json');
  const defaults: BackupSettings = { location: path.join(applicationData, 'Daily Backups'), retention: 30 };
  const root = fs.realpathSync(projectRoot);
  let queue: Promise<void> = Promise.resolve();
  let pending: { id: string; until: number; origin: string; previousDatabaseHash: string; database: string | null } | undefined;
  let completed: { id: string; until: number; origin: string } | undefined;

  function readSettings(): BackupSettings {
    return fs.existsSync(settingsPath) ? JSON.parse(fs.readFileSync(settingsPath, 'utf8')) : defaults;
  }

  function localDirectory(location: string): string {
    if (!/^[a-z]:[\\/]/i.test(location) || path.parse(location).root === path.normalize(location)) {
      throw new Error('Choose a folder on a local Windows drive.');
    }
    let existing = path.resolve(location);
    while (!fs.existsSync(existing)) existing = path.dirname(existing);
    const resolved = path.resolve(fs.realpathSync(existing), path.relative(existing, location));
    const relative = path.relative(root, resolved);
    if (!/^[a-z]:[\\/]/i.test(resolved) || !relative ||
        (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`))) {
      throw new Error('Keep backups outside the TIME project folder.');
    }
    for (let folder = resolved; ; folder = path.dirname(folder)) {
      if (fs.existsSync(path.join(folder, '.git'))) throw new Error('Choose a folder outside Git repositories.');
      if (folder === path.dirname(folder)) break;
    }
    return resolved;
  }

  function readDatabase(): string | null {
    const database = fs.existsSync(databasePath) ? fs.readFileSync(databasePath, 'utf8') : null;
    if (!verifyDatabase(database)) throw new Error('The local database could not be verified.');
    return database;
  }

  function list(location: string) {
    if (!fs.existsSync(location)) return [];
    return fs.readdirSync(location, { withFileTypes: true }).flatMap((file) => {
      const match = file.isFile() && backupName.exec(file.name);
      if (!match) return [];
      return [{ name: file.name, kind: match[1], day: match[2], timestamp: Number(match[3]) }];
    }).sort((a, b) => b.timestamp - a.timestamp);
  }

  function pruneDaily(location: string, retention: number) {
    for (const old of list(location).filter((file) => file.kind === 'daily').slice(retention)) {
      fs.unlinkSync(path.join(location, old.name));
    }
  }

  async function create(kind: BackupKind, browser: BrowserBackup, day: string, location: string, database = readDatabase()) {
    const name = `TIME-${kind}-${day}-${Date.now()}-${randomUUID()}.timebackup`;
    const file = path.join(location, name);
    const archive: BackupArchive = { version: 1, browser, database };
    const plain = Buffer.from(JSON.stringify(archive), 'utf8');
    if (plain.length > limit) throw new Error('Backup exceeds the 128 MB size limit.');
    const packed = gzipSync(plain);
    const encrypted = await protect(packed);
    if (!(await protect(encrypted, true)).equals(packed)) throw new Error('Backup verification failed.');
    writeAtomic(file, encrypted);
    if (!fs.readFileSync(file).equals(encrypted)) throw new Error('The saved backup failed its disk verification.');
    return name;
  }

  const digest = (database: string | null) => createHash('sha256').update(database ?? '\0').digest('hex');

  return (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    if (request.url !== '/api/local-backups') return next();
    const reply = (status: number, value: object) => {
      response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(value));
    };
    if (request.method !== 'POST' || !trustedLocalRequest(request)) return reply(403, { error: 'Backups are available only from the local TIME app.' });
    if (process.platform !== 'win32') return reply(501, { error: 'Encrypted local backups require Windows.' });

    void requestBody(request).then((body) => {
      const operation = queue.then(async () => {
        let settings = readSettings();
        if (body.action === 'settings') {
          if (typeof body.location !== 'string' || typeof body.retention !== 'number' ||
              !Number.isInteger(body.retention) || body.retention < 1 || body.retention > 365) {
            throw new Error('Choose a backup location and retention between 1 and 365 days.');
          }
          settings = { location: localDirectory(body.location.trim()), retention: body.retention };
          fs.mkdirSync(settings.location, { recursive: true });
          writeAtomic(settingsPath, JSON.stringify(settings));
          pruneDaily(settings.location, settings.retention);
        }

        const location = localDirectory(settings.location);
        const day = typeof body.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : null;
        if (body.action === 'daily' || body.action === 'manual' || body.action === 'prepare') {
          if (!day || !isBrowserBackup(body.browser)) throw new Error('The current browser records could not be verified.');
          if (body.action === 'prepare') {
            if (pending && pending.until >= Date.now()) throw new Error('Another restore is still in progress.');
            const entry = list(location).find(({ name }) => name === body.name);
            if (!entry) throw new Error('The selected backup is unavailable.');
            const encrypted = fs.readFileSync(path.join(location, entry.name));
            if (encrypted.length > limit + 65536) throw new Error('Backup exceeds the 128 MB size limit.');
            const archive: unknown = JSON.parse(gunzipSync(await protect(encrypted, true), { maxOutputLength: limit }).toString('utf8'));
            if (!isRecord(archive) || archive.version !== 1 || !isBrowserBackup(archive.browser) || !verifyDatabase(archive.database)) {
              throw new Error('The selected backup has an invalid format.');
            }
            const currentDatabase = readDatabase();
            await create('safety', body.browser, day, location, currentDatabase);
            const id = randomUUID();
            pending = { id, until: Date.now() + 120000, origin: request.headers.origin!, previousDatabaseHash: digest(currentDatabase), database: archive.database };
            setTimeout(() => { if (pending?.id === id) pending = undefined; }, 120000).unref();
            return reply(200, { token: id, browser: archive.browser });
          }
          if (body.action === 'manual' || !list(location).some((file) => file.kind === 'daily' && file.day === day)) {
            await create(body.action, body.browser, day, location);
          }
          pruneDaily(location, settings.retention);
        } else if (body.action === 'cancel') {
          if (pending && pending.id === body.token && pending.origin === request.headers.origin) pending = undefined;
          return reply(200, { success: true });
        } else if (body.action === 'commit') {
          if (completed && completed.id === body.token && completed.origin === request.headers.origin && completed.until >= Date.now()) {
            return reply(200, { success: true });
          }
          if (!pending || pending.id !== body.token || pending.origin !== request.headers.origin || pending.until < Date.now()) {
            throw new Error('The restore expired. Select the backup again.');
          }
          if (pending.previousDatabaseHash !== digest(readDatabase())) throw new Error('Local records changed during restore. Try again.');
          writeAtomic(databasePath, pending.database ?? '{"users":{}}');
          completed = { id: pending.id, until: pending.until, origin: pending.origin };
          pending = undefined;
          return reply(200, { success: true });
        } else if (body.action !== 'settings' && body.action !== 'status') {
          throw new Error('Unknown backup operation.');
        }

        const files = list(location);
        reply(200, { ...settings, files, lastBackup: files[0]?.timestamp ?? null });
      });
      queue = operation.catch(() => {});
      return operation;
    }).catch((error: unknown) => {
      reply(400, { error: error instanceof Error && !('code' in error) && !(error instanceof SyntaxError)
        ? error.message : 'TIME could not read or verify the local backup. Check the folder and Windows account.' });
    });
  };
}
