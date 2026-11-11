/* AI 生成 By Peng.Guo */
import { useMemo, type CSSProperties } from 'react';
import hljs from 'highlight.js/lib/core';
import graphql from 'highlight.js/lib/languages/graphql';

let registered = false;
function ensureGraphqlLanguage() {
  if (registered) return;
  hljs.registerLanguage('graphql', graphql);
  registered = true;
}

type GqlCodePanelProps = {
  code: string;
  emptyText?: string;
  minHeight?: number;
  maxHeight?: number;
  style?: CSSProperties;
};

/**
 * GraphiQL 风格只读 GQL 面板：highlight.js graphql 高亮 + 白底 + 长行不折行。
 * 格式化仍由 graphql-js print(parse) 负责；本组件只负责展示。
 */
export function GqlCodePanel({
  code,
  emptyText = '—',
  minHeight = 480,
  maxHeight = 720,
  style,
}: GqlCodePanelProps) {
  const html = useMemo(() => {
    const text = code.trim() ? code : emptyText;
    if (!code.trim()) return null;
    ensureGraphqlLanguage();
    try {
      return hljs.highlight(text, { language: 'graphql', ignoreIllegals: true }).value;
    } catch {
      return null;
    }
  }, [code, emptyText]);

  return (
    <pre className="gql-code-panel" style={{ minHeight, maxHeight, ...style }}>
      {html ? (
        <code className="hljs language-graphql" dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <code>{code.trim() ? code : emptyText}</code>
      )}
    </pre>
  );
}
