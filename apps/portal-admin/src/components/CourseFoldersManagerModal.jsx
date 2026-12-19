import React, { useState } from 'react';
import {
  FolderPlus,
  Plus,
  Trash2,
  ExternalLink,
  X,
  Check,
  Loader,
  Folder
} from 'lucide-react';

const SEMESTERS = ['First Semester', 'Second Semester'];

const ensureSemesters = (folder) => ({
  'First Semester': Array.isArray(folder?.semesters?.['First Semester'])
    ? folder.semesters['First Semester']
    : [],
  'Second Semester': Array.isArray(folder?.semesters?.['Second Semester'])
    ? folder.semesters['Second Semester']
    : []
});

const CourseFoldersManagerModal = ({
  isOpen,
  onClose,
  driveFolders,
  setDriveFolders,
  onSave,
  isSaving
}) => {
  const [activeLevelIdx, setActiveLevelIdx] = useState(0);
  const [activeSemester, setActiveSemester] = useState('First Semester');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderUrl, setNewFolderUrl] = useState('');
  const [formError, setFormError] = useState('');

  if (!isOpen) return null;

  const activeLevel = driveFolders[activeLevelIdx] || driveFolders[0];
  if (!activeLevel) return null;

  const semesters = ensureSemesters(activeLevel);
  const activeCourseList = semesters[activeSemester] || [];

  const getLevelTotal = (folder) => {
    const s = ensureSemesters(folder);
    return s['First Semester'].length + s['Second Semester'].length;
  };

  const handleAddFolder = () => {
    const cleanName = newFolderName.trim();
    const cleanUrl = newFolderUrl.trim();

    if (!cleanName) {
      setFormError('Enter a folder name (e.g. BIO 101).');
      return;
    }

    setFormError('');
    const newEntry = {
      id: `fld-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      drive_url: cleanUrl
    };

    setDriveFolders((prev) =>
      prev.map((lvl, idx) => {
        if (idx !== activeLevelIdx) return lvl;
        const currSem = ensureSemesters(lvl);
        return {
          ...lvl,
          semesters: {
            ...currSem,
            [activeSemester]: [...currSem[activeSemester], newEntry]
          }
        };
      })
    );

    setNewFolderName('');
    setNewFolderUrl('');
  };

  const handleUpdateFolder = (folderId, field, value) => {
    setDriveFolders((prev) =>
      prev.map((lvl, idx) => {
        if (idx !== activeLevelIdx) return lvl;
        const currSem = ensureSemesters(lvl);
        return {
          ...lvl,
          semesters: {
            ...currSem,
            [activeSemester]: currSem[activeSemester].map((item) =>
              item.id === folderId ? { ...item, [field]: value } : item
            )
          }
        };
      })
    );
  };

  const handleDeleteFolder = (folderId) => {
    setDriveFolders((prev) =>
      prev.map((lvl, idx) => {
        if (idx !== activeLevelIdx) return lvl;
        const currSem = ensureSemesters(lvl);
        return {
          ...lvl,
          semesters: {
            ...currSem,
            [activeSemester]: currSem[activeSemester].filter((item) => item.id !== folderId)
          }
        };
      })
    );
  };

  const handleUpdateRootUrl = (val) => {
    setDriveFolders((prev) =>
      prev.map((lvl, idx) => (idx === activeLevelIdx ? { ...lvl, drive_url: val } : lvl))
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      data-lenis-prevent="true"
    >
      <div className="bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 rounded-2xl w-full max-w-2xl flex flex-col shadow-2xl overflow-hidden max-h-[90vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-gray-100 dark:border-[#138601]/25 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <FolderPlus className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Course Google Drive Folders
              </h3>
              <p className="text-xs text-gray-500 dark:text-green-200/70">
                Create semester folders (e.g. BIO 101, CHM 101) and link Google Drive URLs for each level.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={onSave} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
            {/* Level Selector Tabs */}
            <div className="flex flex-wrap gap-2">
              {driveFolders.map((lvl, idx) => {
                const isActive = idx === activeLevelIdx;
                const count = getLevelTotal(lvl);
                return (
                  <button
                    key={lvl.level}
                    type="button"
                    onClick={() => {
                      setActiveLevelIdx(idx);
                      setFormError('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#138601] text-white border-[#138601] shadow-xs'
                        : 'bg-gray-50 dark:bg-[#041801]/70 text-gray-700 dark:text-green-200 border-gray-200 dark:border-[#138601]/30 hover:border-[#138601]'
                    }`}
                  >
                    <span>{lvl.shortLevel || lvl.level}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-gray-200/80 dark:bg-[#138601]/25 text-gray-700 dark:text-green-200'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Semester Selector Pills */}
            <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/30">
              {SEMESTERS.map((sem) => {
                const isActive = sem === activeSemester;
                const count = semesters[sem].length;
                return (
                  <button
                    key={sem}
                    type="button"
                    onClick={() => {
                      setActiveSemester(sem);
                      setFormError('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-white dark:bg-[#083002] text-[#138601] dark:text-[#4bd043] shadow-xs'
                        : 'text-gray-600 dark:text-green-200/70 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    <span>{sem}</span>
                    <span className="text-[10px] font-mono opacity-75">({count})</span>
                  </button>
                );
              })}
            </div>

            {/* Add New Course Folder Card */}
            <div className="p-4 rounded-xl border border-amber-300/60 dark:border-amber-700/40 bg-amber-50/50 dark:bg-amber-950/15 space-y-3">
              <div className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#138601] dark:text-[#4bd043]" />
                <span>
                  Create Folder in {activeLevel.level} &mdash; {activeSemester}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  placeholder="Folder name (e.g. BIO 101)"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddFolder();
                    }
                  }}
                  className="sm:col-span-4 text-xs px-3 py-2 rounded-lg border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
                <input
                  type="url"
                  placeholder="https://drive.google.com/drive/folders/..."
                  value={newFolderUrl}
                  onChange={(e) => setNewFolderUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddFolder();
                    }
                  }}
                  className="sm:col-span-6 text-xs font-mono px-3 py-2 rounded-lg border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
                <button
                  type="button"
                  onClick={handleAddFolder}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs font-bold bg-[#138601] hover:bg-[#0f6c01] text-white transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {formError && (
                <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                  {formError}
                </p>
              )}
            </div>

            {/* Existing Folders List */}
            <div className="space-y-2.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-green-200/70">
                {activeLevel.level} &bull; {activeSemester} Folders ({activeCourseList.length})
              </h4>

              {activeCourseList.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 px-4 rounded-xl border border-dashed border-gray-300 dark:border-[#138601]/30 text-center">
                  <Folder className="w-7 h-7 text-amber-500/70 mb-2" />
                  <p className="text-xs text-gray-500 dark:text-green-200/70">
                    No course folders added yet for {activeSemester}. Use the form above to add one.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {activeCourseList.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-lg border border-gray-200 dark:border-[#138601]/25 bg-gray-50/70 dark:bg-[#041801]/60 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => handleUpdateFolder(item.id, 'name', e.target.value)}
                        aria-label="Folder name"
                        className="sm:col-span-3 text-xs font-bold px-2.5 py-1.5 rounded border border-gray-300 dark:border-[#138601]/30 bg-white dark:bg-[#083002] text-gray-900 dark:text-white"
                      />
                      <input
                        type="url"
                        value={item.drive_url || ''}
                        placeholder="https://drive.google.com/..."
                        onChange={(e) => handleUpdateFolder(item.id, 'drive_url', e.target.value)}
                        aria-label="Google Drive URL"
                        className="sm:col-span-7 text-xs font-mono px-2.5 py-1.5 rounded border border-gray-300 dark:border-[#138601]/30 bg-white dark:bg-[#083002] text-gray-900 dark:text-white"
                      />
                      <div className="sm:col-span-2 flex items-center justify-end gap-1">
                        {item.drive_url && (
                          <a
                            href={item.drive_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Test Google Drive link"
                            className="p-1.5 rounded hover:bg-green-100 dark:hover:bg-[#138601]/20 text-[#138601] dark:text-[#4bd043]"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteFolder(item.id)}
                          title="Delete folder"
                          className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Optional Level Root Fallback Drive Link */}
            <div className="pt-3 border-t border-gray-100 dark:border-[#138601]/20 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-gray-600 dark:text-green-200/70">
                  Optional {activeLevel.level} Root Drive Link (Fallback)
                </label>
                {activeLevel.drive_url && (
                  <a
                    href={activeLevel.drive_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#138601] dark:text-[#4bd043] hover:underline"
                  >
                    <span>Test Link</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <input
                type="url"
                placeholder="https://drive.google.com/drive/folders/..."
                value={activeLevel.drive_url || ''}
                onChange={(e) => handleUpdateRootUrl(e.target.value)}
                className="w-full text-xs font-mono px-3 py-2 rounded-lg border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#138601]"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 p-4 border-t border-gray-100 dark:border-[#138601]/25 bg-gray-50/60 dark:bg-[#041801]/60 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-200/60 dark:hover:bg-white/5 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-semibold text-white bg-[#138601] hover:bg-[#0f6c01] shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {isSaving ? (
                <>
                  <Loader className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving Folders...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Save Drive Folders</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CourseFoldersManagerModal;
