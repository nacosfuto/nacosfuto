/**
 * geminiService.js
 * AI Curriculum Generation powered by Gemini 2.5 Flash for Upskill Hub.
 */

export const aiService = {
  /**
   * Generates a full course curriculum using Gemini REST API or rich fallback curriculum.
   */
  async generateCurriculum(
    title,
    description = "",
    level = "beginner",
    tags = [],
    referenceVideos = "",
    additionalInfo = ""
  ) {
    try {
      // Proxy through server-side /api/ai/generate-curriculum so GEMINI_API_KEY is never exposed in browser bundles
      const response = await fetch("/api/ai/generate-curriculum", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          level,
          tags,
          referenceVideos,
          additionalInfo,
        }),
      });

      if (!response.ok) {
        throw new Error(`AI proxy returned status ${response.status}`);
      }

      const data = await response.json();
      const topics = Array.isArray(data.topics) ? data.topics : [];
      if (topics.length === 0) {
        return this.getMockGeneratedCurriculum(title, level);
      }

      return topics.map((t, idx) => {
        let cleanId = t.video_url || "W6NZfCO5SIk";
        if (cleanId.includes("v=")) {
          cleanId = cleanId.split("v=")[1].split("&")[0];
        }
        if (cleanId.includes("youtu.be/")) {
          cleanId = cleanId.split("youtu.be/")[1].split("?")[0];
        }

        return {
          id: `topic-${Date.now()}-${idx}`,
          title: t.title || `Module ${idx + 1}`,
          summary_text: t.summary_text || `Comprehensive study of ${t.title || title}.`,
          video_url: cleanId.substring(0, 11),
          duration: t.duration || "15:00",
          start_playing_at: Math.max(0, Math.floor(Number(t.start_playing_at) || 0)),
          order_index: idx + 1,
          is_ai_generated: true,
        };
      });
    } catch (e) {
      console.warn("AI generation failed, falling back to generated topics:", e);
      return this.getMockGeneratedCurriculum(title, level);
    }
  },

  getMockGeneratedCurriculum(title, level) {
    return [
      {
        id: `topic-${Date.now()}-1`,
        title: `Introduction & Core Architecture of ${title}`,
        summary_text: `Comprehensive foundational overview of ${title}. In this module, learners examine core paradigms, system requirements, development toolchains, and initial workspace configuration for ${level} developers.`,
        video_url: "W6NZfCO5SIk",
        start_playing_at: 0,
        duration: "14:20",
        order_index: 1,
        is_ai_generated: true,
      },
      {
        id: `topic-${Date.now()}-2`,
        title: `Deep Dive: Data Structures & State Flow in ${title}`,
        summary_text: `Understanding data manipulation patterns, functional transformations, and memory efficiency in ${title}. Practical examples covering real-world industry benchmarks and design patterns.`,
        video_url: "W6NZfCO5SIk",
        start_playing_at: 860,
        duration: "18:45",
        order_index: 2,
        is_ai_generated: true,
      },
      {
        id: `topic-${Date.now()}-3`,
        title: `Advanced Implementation & Scalability Techniques`,
        summary_text: `Scalability, modular architecture, and edge-case management. Covers error recovery, caching layers, and asynchronous operations tailored for ${title}.`,
        video_url: "PoRJizFvM7s",
        start_playing_at: 0,
        duration: "21:30",
        order_index: 3,
        is_ai_generated: true,
      },
      {
        id: `topic-${Date.now()}-4`,
        title: `Production Deployment, CI/CD & Best Practices`,
        summary_text: `Packaging your project, writing integration tests, and configuring high-availability deployment pipelines for ${title}.`,
        video_url: "SqcY0GlETPk",
        start_playing_at: 0,
        duration: "16:15",
        order_index: 4,
        is_ai_generated: true,
      },
    ];
  },
};
