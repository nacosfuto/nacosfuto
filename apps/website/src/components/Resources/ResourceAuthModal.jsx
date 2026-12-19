import React from 'react';
import { FiLock, FiX, FiArrowRight } from 'react-icons/fi';

const ResourceAuthModal = ({
  isOpen,
  onClose,
  targetFolderLabel,
  targetResource,
  handleRedirectToSignIn,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 rounded-[var(--radius-card)] w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded bg-[#138601]/15 text-[#138601] dark:text-[#4bd043] flex items-center justify-center">
              <FiLock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">Portal Sign-In Required</h3>
              <p className="text-[11px] text-gray-500 dark:text-green-200/70">NACOS FUTO Academic Portal</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#041801] transition-colors cursor-pointer"
          >
            <FiX className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded bg-[#f8fafc] dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/30 space-y-2">
          <p className="text-xs text-gray-700 dark:text-green-100 leading-relaxed">
            {targetFolderLabel ? (
              <>
                Please sign in to your <strong>NACOS FUTO student account</strong> to open and access the course folders and linked Google Drive materials.
              </>
            ) : (
              <>
                Previewing materials is free for all students. To <strong>download and save</strong> official lecture notes, textbooks, and past examination solutions to your device, please sign in to your student portal account.
              </>
            )}
          </p>
          {targetFolderLabel && (
            <div className="pt-2 border-t border-gray-200 dark:border-[#138601]/20">
              <p className="text-[11px] text-gray-500 dark:text-green-200/70 font-semibold truncate">
                Selected folder: {targetFolderLabel}
              </p>
            </div>
          )}
          {targetResource && (
            <div className="pt-2 border-t border-gray-200 dark:border-[#138601]/20">
              <p className="text-[11px] text-gray-500 dark:text-green-200/70 font-semibold truncate">
                Ready to download: {targetResource.course_code ? `${targetResource.course_code} — ` : ''}{targetResource.title}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto flex-1 px-4 py-2.5 rounded text-xs font-semibold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-[#041801] hover:bg-gray-200 dark:hover:bg-[#138601]/20 border border-gray-200 dark:border-[#138601]/30 transition-colors cursor-pointer text-center"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleRedirectToSignIn}
            className="w-full sm:w-auto flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded text-xs font-semibold text-white bg-[#138601] hover:bg-[#0f6c01] shadow-xs transition-colors cursor-pointer"
          >
            <span>Sign In to Portal</span>
            <FiArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ResourceAuthModal;
