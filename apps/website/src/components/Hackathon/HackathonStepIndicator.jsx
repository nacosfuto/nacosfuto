import React from 'react';

const STEPS = [
  { num: 1, label: '1. Builder / Lead' },
  { num: 2, label: '2. Member Roster' },
  { num: 3, label: '3. Product Pitch' },
];

const HackathonStepIndicator = ({ step }) => (
  <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-8">
    {STEPS.map(({ num, label }) => (
      <div
        key={num}
        className={`p-3 rounded border-2 font-mono text-center text-xs font-bold transition-all ${
          step >= num
            ? 'bg-amber-400 text-gray-950 border-gray-900 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]'
            : 'bg-white dark:bg-[#072402] border-gray-300 dark:border-[#138601]/40 text-gray-400'
        }`}
      >
        {label}
      </div>
    ))}
  </div>
);

export default HackathonStepIndicator;
