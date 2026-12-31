import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';

export interface StoredS3Object {
  body: Buffer;
  contentType: string;
  etag: string;
  checksumSha256?: string;
}

export interface LocalS3TestServer {
  endpoint: string;
  port: number;
  objects: Map<string, StoredS3Object>;
  close: () => Promise<void>;
}

export function applySafeCorsHeaders(req: http.IncomingMessage, res: http.ServerResponse): void {
  res.setHeader('Vary', 'Origin');
  switch (req.headers.origin) {
    case 'http://localhost:3000':
      res.setHeader('Access-Control-Allow-Origin', 'http://localhost:3000');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      break;
    case 'http://127.0.0.1:3000':
      res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:3000');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      break;
    case 'http://localhost:3001':
      res.setHeader('Access-Control-Allow-Origin', 'http://localhost:3001');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      break;
    case 'http://127.0.0.1:3001':
      res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:3001');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      break;
    case 'http://localhost:3002':
      res.setHeader('Access-Control-Allow-Origin', 'http://localhost:3002');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      break;
    case 'http://127.0.0.1:3002':
      res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:3002');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      break;
    default:
      // Unrecognized origin: omit CORS & credentials headers completely
      break;
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, PUT, POST, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'content-type, content-length, x-amz-checksum-sha256, authorization, x-amz-date, x-amz-security-token',
  );
  res.setHeader('Access-Control-Expose-Headers', 'ETag, x-amz-checksum-sha256');
}

/**
 * Ephemeral local S3-compatible HTTP server for testing real AWS SDK v3 SigV4
 * presigned PUT/GET URLs, HeadObject, CopyObject, DeleteObject, and browser CORS XHR
 * without modifying production S3 or read-only Docker Compose definitions.
 */
export async function startLocalS3TestServer(port = 0): Promise<LocalS3TestServer> {
  const objects = new Map<string, StoredS3Object>();

  const server = http.createServer((req, res) => {
    applySafeCorsHeaders(req, res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
    const cleanPath = decodeURIComponent(urlObj.pathname.replace(/^\/+/, ''));
    const slashIdx = cleanPath.indexOf('/');
    const objectPath = slashIdx >= 0 ? cleanPath : cleanPath;

    if (req.method === 'PUT') {
      const copySource = req.headers['x-amz-copy-source'];
      if (typeof copySource === 'string' && copySource.length > 0) {
        const normalizedSource = decodeURIComponent(copySource.replace(/^\/+/, ''));
        const src = objects.get(normalizedSource);
        if (!src) {
          res.writeHead(404, { 'Content-Type': 'application/xml' });
          res.end('<Error><Code>NoSuchKey</Code></Error>');
          return;
        }
        objects.set(objectPath, { ...src });
        res.writeHead(200, { 'Content-Type': 'application/xml' });
        res.end(
          `<CopyObjectResult><ETag>${src.etag}</ETag><LastModified>${new Date().toISOString()}</LastModified></CopyObjectResult>`,
        );
        return;
      }

      const chunks: Buffer[] = [];
      req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
      req.on('end', () => {
        const body = Buffer.concat(chunks);
        const etag = `"${crypto.createHash('md5').update(body).digest('hex')}"`;
        const sha256 = crypto.createHash('sha256').update(body).digest('base64');
        const contentType =
          (typeof req.headers['content-type'] === 'string' && req.headers['content-type']) ||
          'application/octet-stream';
        objects.set(objectPath, { body, contentType, etag, checksumSha256: sha256 });
        res.writeHead(200, { ETag: etag, 'x-amz-checksum-sha256': sha256 });
        res.end();
      });
      return;
    }

    if (req.method === 'HEAD') {
      const found = objects.get(objectPath);
      if (!found) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, {
        'Content-Length': String(found.body.length),
        'Content-Type': found.contentType,
        ETag: found.etag,
        ...(found.checksumSha256 ? { 'x-amz-checksum-sha256': found.checksumSha256 } : {}),
      });
      res.end();
      return;
    }

    if (req.method === 'GET') {
      const found = objects.get(objectPath);
      if (!found) {
        res.writeHead(404, { 'Content-Type': 'application/xml' });
        res.end('<Error><Code>NoSuchKey</Code></Error>');
        return;
      }

      const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : undefined;
      if (rangeHeader && rangeHeader.startsWith('bytes=')) {
        const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
        const start = Math.max(0, Number(startStr || 0));
        const end = Math.min(
          found.body.length - 1,
          endStr ? Number(endStr) : found.body.length - 1,
        );
        const slice = found.body.subarray(start, end + 1);
        res.writeHead(206, {
          'Content-Length': String(slice.length),
          'Content-Range': `bytes ${start}-${end}/${found.body.length}`,
          'Content-Type': found.contentType,
          ETag: found.etag,
          'Cache-Control': 'private, no-store, max-age=0',
        });
        res.end(slice);
        return;
      }

      res.writeHead(200, {
        'Content-Length': String(found.body.length),
        'Content-Type': found.contentType,
        ETag: found.etag,
        'Cache-Control': 'private, no-store, max-age=0',
      });
      res.end(found.body);
      return;
    }

    if (req.method === 'DELETE') {
      objects.delete(objectPath);
      res.writeHead(204);
      res.end();
      return;
    }

    res.writeHead(405);
    res.end();
  });

  await new Promise<void>((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve());
  });

  const addr = server.address() as AddressInfo;
  return {
    endpoint: `http://127.0.0.1:${addr.port}`,
    port: addr.port,
    objects,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

if (process.argv[1]?.includes('s3-test-server')) {
  const port = Number(process.env.S3_TEST_PORT || 9099);
  startLocalS3TestServer(port).then((s) => {
    console.log(`LOCAL_S3_TEST_SERVER_READY ${s.endpoint}`);
  });
}
