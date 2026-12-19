import React from 'react';
import { FiBookOpen, FiSearch } from 'react-icons/fi';
import { getAppUrls } from '@nacos/config/urls';

const ResourceTaskbar = ({
  selectedLevel,
  setSelectedLevel,
  selectedSemester,
  setSelectedSemester,
  searchQuery,
  setSearchQuery,
  user,
  handleRedirectToSignIn,
  handleHeroSearchSubmit,
  scrollToCatalog,
}) => (
  <div className="bg-[#083002] border-b border-[#138601]/30 py-2 sm:py-2.5 px-3 sm:px-4 sticky top-0 z-20 shadow-md">
    <div className="site-container flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 sm:gap-4">
      <div className="flex items-center justify-between gap-2 w-full md:w-auto">
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded bg-[#138601] flex items-center justify-center text-white shadow-xs font-black text-xs sm:text-sm">
            <FiBookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <span className="hidden sm:inline font-black tracking-wider text-xs uppercase text-white">
            NACOS Library
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <select
            id="top-resource-level-filter"
            aria-label="Filter by academic level"
            value={selectedLevel}
            onChange={(e) => {
              setSelectedLevel(e.target.value);
              scrollToCatalog();
            }}
            className="px-2 py-1.5 rounded bg-[#041801] text-xs font-medium text-white border border-[#138601]/40 focus:outline-none focus:ring-1 focus:ring-[#4bd043] transition-colors cursor-pointer"
          >
            <option value="All Levels" className="bg-[#083002] text-white">All Levels</option>
            <option value="100 Level" className="bg-[#083002] text-white">100L</option>
            <option value="200 Level" className="bg-[#083002] text-white">200L</option>
            <option value="300 Level" className="bg-[#083002] text-white">300L</option>
            <option value="400 Level" className="bg-[#083002] text-white">400L</option>
            <option value="500 Level" className="bg-[#083002] text-white">500L</option>
          </select>

          <select
            id="top-resource-semester-filter"
            aria-label="Filter by semester"
            value={selectedSemester}
            onChange={(e) => {
              setSelectedSemester(e.target.value);
              scrollToCatalog();
            }}
            className="px-2 py-1.5 rounded bg-[#041801] text-xs font-medium text-white border border-[#138601]/40 focus:outline-none focus:ring-1 focus:ring-[#4bd043] transition-colors cursor-pointer"
          >
            <option value="All Semesters" className="bg-[#083002] text-white">All Terms</option>
            <option value="First Semester" className="bg-[#083002] text-white">1st Sem</option>
            <option value="Second Semester" className="bg-[#083002] text-white">2nd Sem</option>
          </select>
        </div>

        <div className="shrink-0">
          {user ? (
            <a
              href={getAppUrls().portal}
              className="text-xs text-white hover:text-[#4bd043] font-semibold transition-colors truncate max-w-[90px] sm:max-w-none inline-block"
            >
              <span className="font-bold underline text-[#4bd043]">{user.firstName || user.name || 'Student'}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={handleRedirectToSignIn}
              className="text-xs text-white hover:text-[#4bd043] font-semibold transition-colors cursor-pointer px-2 py-1 rounded hover:bg-white/5 whitespace-nowrap"
            >
              Log in
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleHeroSearchSubmit} className="w-full md:flex-1 md:max-w-md lg:max-w-lg">
        <div className="relative flex items-center w-full shadow-xs">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, author, course code..."
            className="w-full bg-white text-gray-900 placeholder-gray-400 text-xs sm:text-sm pl-3 pr-10 py-1.5 sm:py-2 rounded-sm border border-transparent focus:outline-none focus:ring-2 focus:ring-[#4bd043] transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-9 text-gray-400 hover:text-gray-700 text-xs font-bold p-1 cursor-pointer"
              title="Clear search"
            >
              ✕
            </button>
          )}
          <button
            type="submit"
            aria-label="Search"
            className="absolute right-0 top-0 bottom-0 px-3 bg-[#138601] hover:bg-[#0f6c01] text-white flex items-center justify-center rounded-r-sm transition-colors cursor-pointer"
          >
            <FiSearch className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </div>
  </div>
);

export default ResourceTaskbar;
