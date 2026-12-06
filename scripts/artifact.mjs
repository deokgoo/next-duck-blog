/**
 * artifact.mjs
 *
 * Firestore `artifacts` 컬렉션 CRUD — OpenCode artifact 스킬이 사용한다.
 *
 * 사용법:
 *   node scripts/artifact.mjs create --file <html파일> --title "제목" [--slug <slug>] [--visibility public|private] [--description "설명"]
 *   node scripts/artifact.mjs list
 *   node scripts/artifact.mjs get --slug <slug>            # html 포함 JSON 출력
 *   node scripts/artifact.mjs update --slug <slug> [--file <html파일>] [--title "제목"] [--description "설명"] [--visibility public|private]
 *   node scripts/artifact.mjs delete --slug <slug>
 *
 * 출력: JSON (stdin이 아닌 stdout). create는 { id, url } 반환.
 */

import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { config: dotenvConfig } = require('dotenv');
dotenvConfig({ path: path.join(__dirname, '../.env.local') });

admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  }),
});

const db = getFirestore(admin.app(), process.env.FIREBASE_DATABASE_ID || '(default)');
const COLLECTION = 'artifacts';

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    } else {
      args._.push(argv[i]);
    }
  }
  return args;
}

function generateSlug(length = 8) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let slug = '';
  for (let i = 0; i < length; i++) slug += chars[Math.floor(Math.random() * chars.length)];
  return slug;
}

function out(obj) {
  console.log(JSON.stringify(obj, null, 2));
}

async function uniqueSlug(preferred) {
  if (preferred) {
    const existing = await db.collection(COLLECTION).doc(preferred).get();
    if (existing.exists) throw new Error(`slug already exists: ${preferred}`);
    return preferred;
  }
  for (;;) {
    const slug = generateSlug();
    const existing = await db.collection(COLLECTION).doc(slug).get();
    if (!existing.exists) return slug;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0];

  if (command === 'create') {
    if (!args.file || !args.title) throw new Error('create requires --file and --title');
    const html = fs.readFileSync(args.file, 'utf8');
    const slug = await uniqueSlug(args.slug);
    const now = Date.now();
    await db.collection(COLLECTION).doc(slug).set({
      title: args.title,
      description: args.description || null,
      html,
      visibility: args.visibility === 'public' ? 'public' : 'private',
      createdAt: now,
      updatedAt: now,
    });
    out({ id: slug, url: `https://duckblog.dev/artifact/${slug}` });
    return;
  }

  if (command === 'list') {
    const snapshot = await db.collection(COLLECTION).orderBy('createdAt', 'desc').get();
    out(
      snapshot.docs.map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          title: d.title,
          description: d.description || null,
          visibility: d.visibility,
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        };
      })
    );
    return;
  }

  if (command === 'get') {
    if (!args.slug) throw new Error('get requires --slug');
    const doc = await db.collection(COLLECTION).doc(args.slug).get();
    if (!doc.exists) throw new Error(`not found: ${args.slug}`);
    out({ id: doc.id, ...doc.data() });
    return;
  }

  if (command === 'update') {
    if (!args.slug) throw new Error('update requires --slug');
    const ref = db.collection(COLLECTION).doc(args.slug);
    const doc = await ref.get();
    if (!doc.exists) throw new Error(`not found: ${args.slug}`);
    const updates = { updatedAt: Date.now() };
    if (args.file) updates.html = fs.readFileSync(args.file, 'utf8');
    if (args.title) updates.title = args.title;
    if (args.description) updates.description = args.description;
    if (args.visibility === 'public' || args.visibility === 'private') {
      updates.visibility = args.visibility;
    }
    await ref.update(updates);
    out({ id: args.slug, updated: Object.keys(updates).filter((k) => k !== 'updatedAt') });
    return;
  }

  if (command === 'delete') {
    if (!args.slug) throw new Error('delete requires --slug');
    await db.collection(COLLECTION).doc(args.slug).delete();
    out({ id: args.slug, deleted: true });
    return;
  }

  throw new Error(`unknown command: ${command || '(none)'} — use create|list|get|update|delete`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(JSON.stringify({ error: err.message }));
    process.exit(1);
  });