import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { API_ORIGIN } from '../lib/session-client';

// Problems keep a path, or a loopback address from older versions. Neither
// depends on where the site runs now.
const ASSET_URL =
  /^(?:http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?)?(\/api\/v1\/assets\/[\w-]+)$/;

function resolveUrl(url: string) {
  const asset = ASSET_URL.exec(url)?.[1];
  return asset ? `${API_ORIGIN}${asset}` : defaultUrlTransform(url);
}

export function MarkdownContent({ source }: { source: string }) {
  return (
    <div className="markdown-content">
      <ReactMarkdown
        urlTransform={resolveUrl}
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeSanitize, rehypeKatex]}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}
