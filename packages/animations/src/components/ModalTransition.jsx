import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { modalBackdropVariants, modalDialogVariants } from '../motion-config.js';

/**
 * Accessible modal overlay + dialog transition wrapper with data-lenis-prevent
 * so nested scroll inside modals always uses native scrolling.
 */
export function ModalTransition({
  isOpen,
  onClose,
  children,
  backdropClassName = 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs',
  panelClassName = 'relative w-full max-w-lg'
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          data-lenis-prevent="true"
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
          className={backdropClassName}
        >
          <motion.div
            variants={modalDialogVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className={panelClassName}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
