/**
 * Strict client-side student name verification against official verified_students record.
 * Every entered word must match an official word (normal or swapped order).
 */
export function verifyStudentNameMatch(inputFirst, inputLast, official) {
  if (!official) return false;

  const cleanInputFirst = String(inputFirst || '').trim().toLowerCase();
  const cleanInputLast = String(inputLast || '').trim().toLowerCase();

  if (!cleanInputFirst || !cleanInputLast) {
    return false;
  }

  if (cleanInputFirst === cleanInputLast && (official.full_name || '').trim().split(/\s+/).length > 1) {
    return false;
  }

  const toTokens = (str) => {
    if (!str || typeof str !== 'string') return [];
    return str
      .toLowerCase()
      .replace(/[-_.,/#!$%^&*;:{}=`~()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter((t) => t.length > 0);
  };

  const inputFirstTokens = toTokens(cleanInputFirst);
  const inputLastTokens = toTokens(cleanInputLast);

  if (inputFirstTokens.length === 0 || inputLastTokens.length === 0) {
    return false;
  }

  const officialFirstTokens = toTokens(official.first_name);
  const officialLastTokens = [
    ...toTokens(official.last_name),
    ...toTokens(official.surname),
  ];
  const officialMiddleTokens = toTokens(official.middle_name);
  const officialAllWords = Array.from(
    new Set([
      ...toTokens(official.full_name),
      ...officialFirstTokens,
      ...officialLastTokens,
      ...officialMiddleTokens,
    ])
  );

  if (officialAllWords.length === 0) {
    return false;
  }

  const allInputTokens = [...inputFirstTokens, ...inputLastTokens];
  if (!allInputTokens.every((token) => officialAllWords.includes(token))) {
    return false;
  }

  const hasOverlap = inputFirstTokens.some((ft) => inputLastTokens.includes(ft));
  if (hasOverlap && officialAllWords.length > 1) {
    return false;
  }

  const effFirstTokens =
    officialFirstTokens.length > 0
      ? officialFirstTokens
      : officialAllWords.length > 1
        ? [officialAllWords[1]]
        : officialAllWords;

  const effLastTokens =
    officialLastTokens.length > 0
      ? officialLastTokens
      : officialAllWords.length > 0
        ? [officialAllWords[0]]
        : [];

  const firstMatchesFirst =
    inputFirstTokens.every(
      (it) => effFirstTokens.includes(it) || officialMiddleTokens.includes(it) || officialAllWords.includes(it)
    ) && inputFirstTokens.some((it) => effFirstTokens.includes(it) || officialMiddleTokens.includes(it));
  const lastMatchesLast =
    inputLastTokens.every((it) => effLastTokens.includes(it) || officialAllWords.includes(it)) &&
    inputLastTokens.some((it) => effLastTokens.includes(it));

  if (firstMatchesFirst && lastMatchesLast) return true;

  const firstMatchesLast =
    inputFirstTokens.every((it) => effLastTokens.includes(it) || officialAllWords.includes(it)) &&
    inputFirstTokens.some((it) => effLastTokens.includes(it));
  const lastMatchesFirst =
    inputLastTokens.every(
      (it) => effFirstTokens.includes(it) || officialMiddleTokens.includes(it) || officialAllWords.includes(it)
    ) && inputLastTokens.some((it) => effFirstTokens.includes(it) || officialMiddleTokens.includes(it));

  if (firstMatchesLast && lastMatchesFirst) return true;

  const firstMatchesAnyOfficial = inputFirstTokens.every((it) => officialAllWords.includes(it));
  const lastMatchesAnyOfficial = inputLastTokens.every((it) => officialAllWords.includes(it));

  if (firstMatchesAnyOfficial && lastMatchesAnyOfficial && officialAllWords.length >= 2) {
    const matchedFirstIndices = inputFirstTokens.map((it) => officialAllWords.indexOf(it)).filter((idx) => idx !== -1);
    const matchedLastIndices = inputLastTokens.map((it) => officialAllWords.indexOf(it)).filter((idx) => idx !== -1);
    return matchedFirstIndices.some((fi) => !matchedLastIndices.includes(fi));
  }

  return false;
}
