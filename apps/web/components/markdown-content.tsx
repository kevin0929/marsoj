'use client';

import { useQuery } from '@tanstack/react-query';
import type { ComponentProps } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { API_ORIGIN, authFetch } from '../lib/session-client';

// Problems keep a path, or a loopback address from older versions. Neither
// depends on where the site runs now.
const ASSET_URL =
  /^(?:http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?)?(\/api\/v1\/assets\/[\w-]+)$/;

function resolveUrl(url: string) {
  const asset = ASSET_URL.exec(url)?.[1];
  return asset ? `${API_ORIGIN}${asset}` : defaultUrlTransform(url);
}

async function loadImage(src: string): Promise<string> {
  const response = await authFetch(src);
  if (!response.ok) throw new Error('無法載入圖片。');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// An <img> address cannot carry the sign-in, so problem images load by request.
function MarkdownImage({ src, alt, title }: ComponentProps<'img'>) {
  const address = typeof src === 'string' ? src : '';
  const isAsset = address.startsWith(`${API_ORIGIN}/api/v1/assets/`);
  const { data } = useQuery({
    queryKey: ['asset', address],
    queryFn: () => loadImage(address),
    enabled: isAsset,
    staleTime: Infinity,
  });
  // eslint-disable-next-line @next/next/no-img-element -- sizes are unknown
  return <img src={isAsset ? data : src} alt={alt ?? ''} title={title} />;
}

export function MarkdownContent({ source }: { source: string }) {
  return (
    <div className="markdown-content">
      <ReactMarkdown
        urlTransform={resolveUrl}
        components={{ img: MarkdownImage }}
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeSanitize, rehypeKatex]}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}
