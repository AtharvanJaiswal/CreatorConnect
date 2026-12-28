/**
 * Text sanitization and URL slugification utilities.
 */

export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function sanitizeText(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F\u007F]/g, '').trim();
}

/**
 * Normalizes a creator's Instagram or YouTube handle (or full profile URL) into a canonical handle
 * and lowercase comparison key to block case/whitespace/URL impersonation variants.
 */
export function normalizeSocialHandle(
  platform: 'INSTAGRAM' | 'YOUTUBE',
  rawInput: string,
): { handle: string; normalizedHandle: string; profileUrl: string } {
  const trimmed = (rawInput ?? '').trim();
  if (!trimmed) {
    throw new Error('Social handle cannot be empty.');
  }

  let candidate = trimmed;

  if (/^https?:\/\//i.test(candidate)) {
    try {
      const parsed = new URL(candidate);
      const pathSegments = parsed.pathname.split('/').filter(Boolean);
      if (platform === 'YOUTUBE') {
        const atSeg = pathSegments.find((seg) => seg.startsWith('@'));
        if (atSeg) {
          candidate = atSeg;
        } else if (
          (pathSegments[0] === 'channel' ||
            pathSegments[0] === 'c' ||
            pathSegments[0] === 'user') &&
          pathSegments[1]
        ) {
          candidate = pathSegments[1];
        } else if (pathSegments[0]) {
          candidate = pathSegments[0];
        }
      } else if (pathSegments[0]) {
        candidate = pathSegments[0];
      }
    } catch {
      // Fallback to raw string cleanup if URL parsing fails
    }
  }

  let start = 0;
  while (start < candidate.length && candidate[start] === '@') {
    start++;
  }
  let end = candidate.length;
  while (end > start && candidate[end - 1] === '/') {
    end--;
  }
  candidate = candidate.slice(start, end).trim();
  // Strip query parameters or fragments if appended to bare handle
  candidate = (candidate.split(/[?#]/)[0] ?? '').trim();

  if (!candidate || candidate.length > 100 || /\s/.test(candidate)) {
    throw new Error('Invalid social handle format.');
  }

  const normalizedHandle = candidate.toLowerCase();
  const profileUrl =
    platform === 'YOUTUBE'
      ? candidate.startsWith('UC') && candidate.length === 24
        ? `https://www.youtube.com/channel/${candidate}`
        : `https://www.youtube.com/@${candidate}`
      : `https://www.instagram.com/${candidate}`;

  return {
    handle: candidate,
    normalizedHandle,
    profileUrl,
  };
}
