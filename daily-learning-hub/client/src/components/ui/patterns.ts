import type { CSSProperties } from 'react';

type ThemeColor = 'cyan' | 'purple' | 'orange';

const themeVars: Record<ThemeColor, { color: string; glow: string; border: string; bgAlpha: string }> = {
  cyan:   { color: 'var(--tab-cyan)',   glow: 'var(--glow-cyan)',   border: 'var(--border-cyan)',   bgAlpha: 'rgba(34,209,217,0.1)' },
  purple: { color: 'var(--tab-purple)', glow: 'var(--glow-purple)', border: 'var(--border-purple)', bgAlpha: 'rgba(160,106,255,0.1)' },
  orange: { color: 'var(--tab-orange)', glow: 'var(--glow-orange)', border: 'var(--border-orange)', bgAlpha: 'rgba(255,159,67,0.1)' },
};

export const sharedStyles = {
  /** 通用面板卡片容器 */
  panel: (theme?: ThemeColor): CSSProperties => ({
    background: 'var(--panel-primary)',
    border: `1px solid ${theme ? themeVars[theme].border : 'var(--border-primary)'}`,
    borderRadius: 'var(--r-md)',
    padding: '24px',
    display: 'flex',
    flexDirection: 'column',
  }),

  /** 二级面板 */
  panelSecondary: (theme?: ThemeColor): CSSProperties => ({
    background: 'var(--panel-secondary)',
    border: `1px solid ${theme ? themeVars[theme].border : 'var(--border-secondary)'}`,
    borderRadius: 'var(--r-md)',
    padding: '24px',
  }),

  /** 输入框 */
  input: (theme?: ThemeColor): CSSProperties => ({
    background: 'var(--input-bg)',
    color: 'var(--title)',
    border: `1px solid ${theme ? themeVars[theme].border : 'var(--border-secondary)'}`,
    borderRadius: 'var(--r-sm)',
    padding: '10px 12px',
    fontSize: '14px',
    outline: 'none',
    transition: 'var(--transition)',
    width: '100%',
  }),

  /** 主按钮（纯色填充） */
  button: (theme: ThemeColor): CSSProperties => ({
    background: themeVars[theme].color,
    color: theme === 'purple' ? '#fff' : '#0a1628',
    borderRadius: 'var(--r-sm)',
    padding: '8px 16px',
    fontSize: '14px',
    fontWeight: 600,
    cursor: 'pointer',
    border: 'none',
    transition: 'all var(--transition)',
  }),

  /** 幽灵按钮（描边） */
  buttonGhost: (theme: ThemeColor): CSSProperties => ({
    background: 'var(--input-bg)',
    color: themeVars[theme].color,
    border: `1px solid ${themeVars[theme].border}`,
    borderRadius: 'var(--r-sm)',
    padding: '8px 16px',
    fontSize: '14px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all var(--transition)',
  }),

  /** 渐变大按钮 */
  buttonGradient: (theme: ThemeColor): CSSProperties => {
    const grad: Record<ThemeColor, string> = {
      cyan: 'linear-gradient(135deg, var(--tab-cyan), #7ef0f5)',
      purple: 'linear-gradient(135deg, var(--tab-purple), #c47aff)',
      orange: 'linear-gradient(135deg, var(--tab-orange), #ffb77c)',
    };
    return {
      background: grad[theme],
      color: '#0a1628',
      borderRadius: 'var(--r-sm)',
      padding: '12px 28px',
      fontSize: '16px',
      fontWeight: 700,
      cursor: 'pointer',
      border: 'none',
      transition: 'all var(--transition)',
    };
  },

  /** 状态徽章 */
  badge: (status: 'success' | 'danger' | 'warning' | 'info', theme?: ThemeColor): CSSProperties => {
    const colors: Record<string, { bg: string; color: string }> = {
      success: { bg: 'rgba(56,217,169,0.15)', color: 'var(--success)' },
      danger:  { bg: 'rgba(255,107,107,0.15)', color: 'var(--danger)' },
      warning: { bg: 'rgba(240,192,96,0.15)', color: 'var(--warning)' },
      info:    { bg: theme ? themeVars[theme].bgAlpha : 'rgba(160,106,255,0.15)', color: theme ? themeVars[theme].color : 'var(--tab-purple)' },
    };
    const c = colors[status];
    return {
      background: c.bg,
      color: c.color,
      borderRadius: '999px',
      padding: '2px 10px',
      fontSize: '12px',
      fontWeight: 600,
      display: 'inline-flex',
      alignItems: 'center',
      gap: '4px',
    };
  },

  /** 统计数字 */
  statValue: (color?: string): CSSProperties => ({
    fontSize: '28px',
    fontWeight: 700,
    color: color || 'var(--title)',
    lineHeight: 1.2,
  }),

  statLabel: (): CSSProperties => ({
    fontSize: '12px',
    color: 'var(--hint)',
    marginTop: '2px',
  }),

  /** 区块标题 */
  sectionTitle: (theme?: ThemeColor): CSSProperties => ({
    fontSize: '18px',
    fontWeight: 700,
    color: theme ? themeVars[theme].color : 'var(--title)',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginBottom: '16px',
  }),

  /** Dashboard 统计卡片 */
  statCard: (theme?: ThemeColor): CSSProperties => ({
    background: 'var(--panel-primary)',
    border: `1px solid ${theme ? themeVars[theme].border : 'var(--border-primary)'}`,
    borderRadius: 'var(--r-md)',
    padding: '18px 22px',
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
  }),
};

/** 按钮 hover glow 事件处理 */
export function applyBtnHover(theme: ThemeColor) {
  const v = themeVars[theme];
  return {
    onMouseEnter: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.currentTarget.style.boxShadow = `0 0 18px ${v.glow}`;
      e.currentTarget.style.transform = 'translateY(-1px)';
    },
    onMouseLeave: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.currentTarget.style.boxShadow = 'none';
      e.currentTarget.style.transform = 'translateY(0)';
    },
  };
}

/** 输入框 focus/blur 事件 */
export function applyInputFocus(theme: ThemeColor) {
  const v = themeVars[theme];
  return {
    onFocus: (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      e.currentTarget.style.borderColor = v.color;
      e.currentTarget.style.boxShadow = `0 0 0 2px ${v.glow}`;
    },
    onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      e.currentTarget.style.borderColor = v.border;
      e.currentTarget.style.boxShadow = 'none';
    },
  };
}
