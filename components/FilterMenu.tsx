'use client';

import { useEffect, type ReactNode } from 'react';
import { motion } from 'motion/react';

export default function FilterMenu({ children, onClose }: {
  children: ReactNode;
  onClose: () => void;
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <>
      <div className="fixed inset-0 z-[80] bg-black/20 sm:z-40 sm:bg-transparent" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[81] max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 bg-white py-2 shadow-xl dark:border-white/10 dark:bg-[#1C1C21] sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-[calc(100%+12px)] sm:z-50 sm:max-h-[min(70dvh,max(5rem,calc(100dvh-16rem)))] sm:w-60"
      >
        {children}
      </motion.div>
    </>
  );
}
