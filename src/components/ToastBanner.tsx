import React from 'react';

interface ToastBannerProps {
  message: string | null;
  icon?: string;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({
  message,
  icon = 'check_circle',
}) => {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-24 right-6 z-[70] bg-inverse-surface text-inverse-on-surface px-5 py-3 rounded-full shadow-xl flex items-center gap-2.5 border border-outline-variant/20 transition-all duration-200"
    >
      <span className="material-symbols-outlined text-[20px] text-primary-fixed">
        {icon}
      </span>
      <span className="font-label-md text-[13px]">{message}</span>
    </div>
  );
};
