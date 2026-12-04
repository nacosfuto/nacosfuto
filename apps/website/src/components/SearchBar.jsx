import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiSearch } from 'react-icons/fi';

function SearchBar({ isHeroTransparent = false }) {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [suggestions, setSuggestions] = useState([]);

  const knownRoutes = [
    'home', 
    'about',
    'admissions',
    'programs',
    'campus-tour',
    'contact',
    'report-emergency',
  ];

  const handleSearch = (e) => {
    if (e.key === 'Enter' && search.trim()) {
      const query = search.trim().toLowerCase();

      if (knownRoutes.includes(query)) {
        navigate(`/${query}`);
      } else {
        navigate(`/search?q=${encodeURIComponent(query)}`);
      }

      setSearch('');
      setSuggestions([]);
    }
  };

  const handleInputChange = (e) => {
    const value = e.target.value;
    setSearch(value);

    if (value.trim()) {
      const filteredSuggestions = knownRoutes.filter((route) =>
        route.toLowerCase().includes(value.trim().toLowerCase())
      );
      setSuggestions(filteredSuggestions);
    } else {
      setSuggestions([]);
    }
  };

  return (
    <div className="hidden md:flex items-center relative w-full">
      <FiSearch className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-sm z-10 transition-colors ${
        isHeroTransparent ? 'text-white/75' : 'text-gray-400 dark:text-gray-300'
      }`} />
      <input
        type="text"
        value={search}
        onChange={handleInputChange}
        onKeyDown={handleSearch}
        className={`pl-9 pr-3.5 h-10 rounded-[var(--radius-button)] border focus:outline-none focus-visible:ring-2 w-full text-xs shadow-[var(--shadow-xs)] transition-all duration-200 ${
          isHeroTransparent
            ? 'bg-white/10 border-white/25 text-white placeholder-white/75 backdrop-blur-xs focus:bg-black/45 focus:border-[#4bd043] focus-visible:ring-[#4bd043]/40'
            : 'bg-white dark:bg-[#041801] border-gray-300 dark:border-[#138601]/40 focus:border-[#138601] dark:focus:border-[#4bd043] focus-visible:ring-[#138601]/30 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400'
        }`}
        placeholder="Search..."
      />
      {suggestions.length > 0 && (
        <ul className="absolute top-full mt-1.5 left-0 w-full p-1 bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 rounded-[var(--radius-button)] shadow-[var(--shadow-md)] z-50 overflow-hidden">
          {suggestions.map((suggestion) => (
            <li
              key={suggestion}
              className="px-3.5 py-2 text-xs text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-[#041801] cursor-pointer rounded-[var(--radius-control)] transition-colors"
              onClick={() => {
                navigate(`/${suggestion}`);
                setSearch('');
                setSuggestions([]);
              }}
            >
              {suggestion.charAt(0).toUpperCase() + suggestion.slice(1)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default SearchBar;