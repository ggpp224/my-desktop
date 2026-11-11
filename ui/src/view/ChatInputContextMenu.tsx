/* AI 生成 By Peng.Guo */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { AppThemeTokens } from '../domain/theme/appTheme';

export type ChatInputContextMenuProps = {
  x: number;
  y: number;
  canCut: boolean;
  canCopy: boolean;
  themeTokens: AppThemeTokens;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
};

function ScissorsIcon({ color }: { color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="6" cy="6" r="2.5" stroke={color} strokeWidth="1.6" />
      <circle cx="6" cy="18" r="2.5" stroke={color} strokeWidth="1.6" />
      <path d="M8.2 7.5 20 18M8.2 16.5 20 6" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function CopyIcon({ color }: { color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="8" y="8" width="11" height="11" rx="1.5" stroke={color} strokeWidth="1.6" />
      <path d="M6 15.5V5.5A1.5 1.5 0 0 1 7.5 4H16" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function PasteIcon({ color }: { color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M8 5.5h1.2A1.8 1.8 0 0 1 11 4h2a1.8 1.8 0 0 1 1.8 1.5H16A1.5 1.5 0 0 1 17.5 7v12A1.5 1.5 0 0 1 16 20.5H8A1.5 1.5 0 0 1 6.5 19V7A1.5 1.5 0 0 1 8 5.5Z"
        stroke={color}
        strokeWidth="1.6"
      />
      <path d="M9.5 12.5h5M9.5 15.5h5" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

type MenuItemProps = {
  label: string;
  disabled?: boolean;
  icon: ReactNode;
  textColor: string;
  hoverBg: string;
  onClick: () => void;
};

function MenuItem({ label, disabled, icon, textColor, hoverBg, onClick }: MenuItemProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      onMouseEnter={(e) => {
        if (!disabled) e.currentTarget.style.background = hoverBg;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'transparent';
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        width: '100%',
        border: 'none',
        background: 'transparent',
        color: textColor,
        opacity: disabled ? 0.38 : 1,
        cursor: disabled ? 'default' : 'pointer',
        padding: '7px 12px',
        fontSize: 13,
        fontFamily: 'inherit',
        textAlign: 'left',
        borderRadius: 6,
      }}
    >
      <span style={{ width: 16, height: 16, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        {icon}
      </span>
      <span>{label}</span>
    </button>
  );
}

function clampMenuPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  margin = 8
): { left: number; top: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = x;
  let top = y;
  if (left + width > vw - margin) left = Math.max(margin, vw - width - margin);
  if (left < margin) left = margin;
  if (top + height > vh - margin) top = Math.max(margin, y - height);
  if (top + height > vh - margin) top = Math.max(margin, vh - height - margin);
  if (top < margin) top = margin;
  return { left, top };
}

/** 聊天输入框自定义右键：剪切 / 拷贝 / 粘贴（portal 到 body，避免被 overflow 裁切） */
export function ChatInputContextMenu({
  x,
  y,
  canCut,
  canCopy,
  themeTokens,
  onCut,
  onCopy,
  onPaste,
}: ChatInputContextMenuProps) {
  const bg = themeTokens.tabInactiveBackground;
  const border = themeTokens.inputBorder;
  const text = themeTokens.textPrimary;
  const hoverBg = themeTokens.workspacePanelSubtleBackground;
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) {
      setPos({ left: x, top: y });
      return;
    }
    const rect = el.getBoundingClientRect();
    setPos(clampMenuPosition(x, y, rect.width, rect.height));
  }, [x, y]);

  const menu = (
    <div
      ref={menuRef}
      role="menu"
      data-testid="chat-input-context-menu"
      style={{
        position: 'fixed',
        left: pos.left,
        top: pos.top,
        zIndex: 2147483000,
        minWidth: 168,
        padding: 4,
        background: bg,
        border: `1px solid ${border}`,
        borderRadius: 10,
        boxShadow: '0 10px 28px rgba(0,0,0,0.28)',
        color: text,
      }}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <MenuItem
        label="剪切"
        disabled={!canCut}
        icon={<ScissorsIcon color={text} />}
        textColor={text}
        hoverBg={hoverBg}
        onClick={onCut}
      />
      <MenuItem
        label="拷贝"
        disabled={!canCopy}
        icon={<CopyIcon color={text} />}
        textColor={text}
        hoverBg={hoverBg}
        onClick={onCopy}
      />
      <MenuItem
        label="粘贴"
        icon={<PasteIcon color={text} />}
        textColor={text}
        hoverBg={hoverBg}
        onClick={onPaste}
      />
    </div>
  );

  if (typeof document === 'undefined') return menu;
  return createPortal(menu, document.body);
}
