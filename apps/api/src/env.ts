import dotenv from 'dotenv';
import path from 'node:path';

// Preload app-local .env before workspace-root fallback so ESM-hoisted singletons
// (such as defaultJwtVerifier in @creatorconnect/auth) observe full config at startup.
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
