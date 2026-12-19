import React from 'react';
import { FiDownload, FiX, FiAlertCircle, FiFileText } from 'react-icons/fi';

const ResourcePreviewModal = ({
  activePreviewResource,
  isPreviewRoute,
  isLoadingPreview,
  previewNotFound,
  previewUrl,
  formatFileSize,
  handleDownloadClick,
  onClose,
  onReturnToCatalog,
}) => {
  if (!activePreviewResource && !(isPreviewRoute && (isLoadingPreview || previewNotFound))) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black flex flex-col w-screen h-screen overflow-hidden animate-in fade-in duration-150">
      <div className="w-full px-4 sm:px-6 py-2.5 sm:py-3 bg-[#083002] border-b border-[#138601]/40 flex items-center justify-between gap-3 shrink-0 text-white shadow-xl z-20">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          {activePreviewResource?.course_code && (
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#138601] text-white shadow-xs shrink-0">
              {activePreviewResource.course_code}
            </span>
          )}
          <div className="min-w-0">
            <h3 className="text-xs sm:text-base font-bold text-white truncate max-w-[200px] sm:max-w-md md:max-w-xl">
              {activePreviewResource?.title || (isLoadingPreview ? 'Loading Resource Preview...' : 'Resource Preview')}
            </h3>
            {activePreviewResource?.file_name && (
              <p className="text-[11px] text-green-200/70 font-mono truncate hidden sm:block">
                {activePreviewResource.file_name} • {formatFileSize(activePreviewResource.file_size)}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {activePreviewResource && (
            <button
              type="button"
              onClick={() => handleDownloadClick(activePreviewResource)}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded text-xs font-semibold text-white bg-[#138601] hover:bg-[#0f6c01] shadow-xs transition-colors cursor-pointer"
            >
              <FiDownload className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="hidden xs:inline">Download</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close preview"
            title="Close"
          >
            <FiX className="w-6 h-6" />
          </button>
        </div>
      </div>

      <div className="flex-1 w-full h-full overflow-hidden bg-neutral-950 flex flex-col relative">
        {isLoadingPreview ? (
          <div className="flex-1 flex flex-col items-center justify-center space-y-3">
            <div className="w-10 h-10 border-3 border-[#138601] border-t-transparent rounded-full animate-spin"></div>
            <p className="text-xs text-gray-300 font-medium">Generating secure resource preview...</p>
          </div>
        ) : previewNotFound ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <FiAlertCircle className="w-16 h-16 text-amber-500" />
            <h4 className="text-base font-bold text-white">Resource Not Found</h4>
            <p className="text-xs text-gray-300 max-w-md">
              The requested resource could not be found or may have been updated.
            </p>
            <button
              type="button"
              onClick={onReturnToCatalog}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] shadow-md transition-colors cursor-pointer"
            >
              <span>Return to Resources Catalog</span>
            </button>
          </div>
        ) : activePreviewResource ? (
          <>
            {(activePreviewResource.file_extension === 'pdf' || activePreviewResource.mime_type === 'application/pdf') && (
              <iframe
                src={previewUrl ? `${previewUrl}#toolbar=1` : ''}
                title={activePreviewResource.title}
                className="w-full h-full flex-1 border-0"
              />
            )}

            {(activePreviewResource.resource_type === 'video' || activePreviewResource.file_extension === 'mp4') && (
              <div className="w-full h-full flex items-center justify-center p-2 sm:p-4 bg-black">
                <video
                  src={previewUrl}
                  controls
                  controlsList="nodownload"
                  preload="metadata"
                  className="w-full h-full max-h-full object-contain"
                >
                  Your browser does not support HTML5 video streaming.
                </video>
              </div>
            )}

            {(activePreviewResource.resource_type === 'image' || ['jpg', 'jpeg', 'png', 'webp'].includes(activePreviewResource.file_extension)) && (
              <div className="w-full h-full flex items-center justify-center p-2 sm:p-4 bg-black">
                <img
                  src={previewUrl}
                  alt={activePreviewResource.title}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            )}

            {!['pdf', 'mp4', 'jpg', 'jpeg', 'png', 'webp'].includes(activePreviewResource.file_extension) && (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
                <FiFileText className="w-16 h-16 text-[#4bd043]" />
                <h4 className="text-base font-bold text-white">Document Preview Not Supported Directly</h4>
                <p className="text-xs text-gray-300 max-w-md">
                  This file ({activePreviewResource.file_name}) cannot be rendered directly inside the web browser previewer. Click download below to view it on your device.
                </p>
                <button
                  type="button"
                  onClick={() => handleDownloadClick(activePreviewResource)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] shadow-md transition-colors cursor-pointer"
                >
                  <FiDownload className="w-4 h-4" />
                  <span>Download {activePreviewResource.file_extension?.toUpperCase() || 'File'}</span>
                </button>
              </div>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
};

export default ResourcePreviewModal;
