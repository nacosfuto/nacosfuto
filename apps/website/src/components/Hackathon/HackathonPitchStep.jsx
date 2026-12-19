import React from 'react';
import { Code, Loader, Send } from 'lucide-react';

const HackathonPitchStep = ({ formData, setFormData, setStep, isSubmitting }) => (
  <div className="space-y-6">
    <div className="border-b-2 border-dashed border-gray-200 dark:border-[#138601]/40 pb-4">
      <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
        <Code className="w-5 h-5 text-amber-500" />
        Product Concept &amp; AI Integration
      </h3>
      <p className="text-xs text-gray-500 dark:text-green-300 font-mono mt-0.5">
        Any product idea is accepted! Describe your product and how it leverages AI.
      </p>
    </div>

    <div>
      <label className="block text-xs font-mono font-bold uppercase text-gray-700 dark:text-green-200 mb-1">
        Working Product Title *
      </label>
      <input
        type="text"
        required
        placeholder="e.g. EduPilot: AI-Powered Academic Coursework & Clearance Companion"
        value={formData.projectTitle}
        onChange={(e) => setFormData({ ...formData, projectTitle: e.target.value })}
        className="w-full px-4 py-2.5 text-sm rounded border-2 border-gray-900 dark:border-[#138601]/60 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
      />
    </div>

    <div>
      <label className="block text-xs font-mono font-bold uppercase text-gray-700 dark:text-green-200 mb-1">
        Problem Statement (What friction or pain point does your product solve?) *
      </label>
      <textarea
        required
        rows={3}
        placeholder="Describe the real-world friction, delay, or problem users or students experience..."
        value={formData.problemStatement}
        onChange={(e) => setFormData({ ...formData, problemStatement: e.target.value })}
        className="w-full px-4 py-2.5 text-sm rounded border-2 border-gray-900 dark:border-[#138601]/60 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
      ></textarea>
    </div>

    <div>
      <label className="block text-xs font-mono font-bold uppercase text-gray-700 dark:text-green-200 mb-1">
        Proposed Solution &amp; How AI is Utilized *
      </label>
      <textarea
        required
        rows={3}
        placeholder="Explain your product features and how AI models, APIs, or smart automation are integrated..."
        value={formData.proposedSolution}
        onChange={(e) => setFormData({ ...formData, proposedSolution: e.target.value })}
        className="w-full px-4 py-2.5 text-sm rounded border-2 border-gray-900 dark:border-[#138601]/60 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
      ></textarea>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div>
        <label className="block text-xs font-mono font-bold uppercase text-gray-700 dark:text-green-200 mb-1">
          Anticipated Tech Stack *
        </label>
        <input
          type="text"
          required
          placeholder="e.g. React, Node.js / Python, AI API / LLM, TailwindCSS"
          value={formData.techStack}
          onChange={(e) => setFormData({ ...formData, techStack: e.target.value })}
          className="w-full px-4 py-2.5 text-sm rounded border-2 border-gray-900 dark:border-[#138601]/60 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
        />
      </div>
      <div>
        <label className="block text-xs font-mono font-bold uppercase text-gray-700 dark:text-green-200 mb-1">
          GitHub Repository URL (Optional at registration)
        </label>
        <input
          type="url"
          placeholder="https://github.com/username/project-repo"
          value={formData.githubRepo}
          onChange={(e) => setFormData({ ...formData, githubRepo: e.target.value })}
          className="w-full px-4 py-2.5 text-sm rounded border-2 border-gray-900 dark:border-[#138601]/60 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
        />
      </div>
    </div>

    <div className="pt-6 flex justify-between items-center">
      <button
        type="button"
        onClick={() => setStep(formData.participationType === 'solo' ? 1 : 2)}
        className="px-5 py-2.5 font-mono text-xs font-semibold text-gray-700 dark:text-gray-300 hover:text-black dark:hover:text-white bg-gray-100 dark:bg-[#041801] rounded border border-gray-300 dark:border-gray-700 transition-colors cursor-pointer"
      >
        Back
      </button>
      <button
        type="submit"
        disabled={isSubmitting}
        className="inline-flex items-center gap-2 px-8 py-3.5 font-mono text-sm font-bold uppercase tracking-wider text-gray-950 bg-amber-400 hover:bg-amber-500 rounded border-2 border-gray-900 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-all disabled:opacity-50 cursor-pointer"
      >
        {isSubmitting ? (
          <Loader className="w-5 h-5 animate-spin text-gray-950" />
        ) : (
          <>
            <Send className="w-4 h-4 text-gray-950" />
            <span>Submit Registration</span>
          </>
        )}
      </button>
    </div>
  </div>
);

export default HackathonPitchStep;
