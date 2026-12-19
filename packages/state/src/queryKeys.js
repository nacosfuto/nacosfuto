export const QUERY_KEYS = {
  courses: ['courses'],
  academicSettings: ['academic-settings'],
  idCardSettings: ['id-card-settings'],
  duesSettings: ['dues-settings'],
  studentResults: (regNo) => ['student-results', String(regNo || '').trim().toUpperCase()],
  studentClearance: (regNo) => ['student-clearance', String(regNo || '').trim().toUpperCase()],
  events: (scope = 'all') => ['events', scope],
  news: (scope = 'all') => ['news', scope],
  gallery: ['gallery'],
  notices: ['notices'],
  homepageCms: ['homepage-cms'],
  electionLive: ['election-live'],
  electionResults: (electionId) => ['election-results', electionId || 'active'],
  electionTurnout: (electionId) => ['election-turnout', electionId || 'active']
};
