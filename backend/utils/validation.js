// Validation for proposal requests. Returns { value } or { error } so the
// controllers can answer 400 instead of throwing (a TypeError in an async
// Express 4 handler used to leave the request hanging).

const LIMITS = {
  coupleNames: 120,
  weddingDate: 40,
  venue: 200,
  city: 120,
  packageType: 50,
  specialRequests: 2000,
  eventName: 80,
  events: 20,
  proposalSection: 20000
};

const THEMES = ['dark', 'light'];
const PROPOSAL_KEYS = ['introduction', 'coveragePlan', 'whatToExpect', 'preWeddingConcept'];

function optionalString(body, key, max, errors) {
  const value = body[key];
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    errors.push(`${key} must be text`);
    return '';
  }
  if (value.trim().length > max) errors.push(`${key} must be at most ${max} characters`);
  return value.trim();
}

function validateProposalInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object.' };
  }

  const errors = [];
  const coupleNames = optionalString(body, 'coupleNames', LIMITS.coupleNames, errors);
  const weddingDate = optionalString(body, 'weddingDate', LIMITS.weddingDate, errors);
  const venue = optionalString(body, 'venue', LIMITS.venue, errors);
  const city = optionalString(body, 'city', LIMITS.city, errors);
  const packageType = optionalString(body, 'packageType', LIMITS.packageType, errors);
  const specialRequests = optionalString(body, 'specialRequests', LIMITS.specialRequests, errors);
  const themeRaw = optionalString(body, 'theme', 10, errors);

  let events = [];
  if (body.events !== undefined && body.events !== null) {
    if (!Array.isArray(body.events) || !body.events.every((e) => typeof e === 'string')) {
      errors.push('events must be a list of text values');
    } else if (body.events.length > LIMITS.events) {
      errors.push(`events can contain at most ${LIMITS.events} items`);
    } else if (body.events.some((e) => e.trim().length > LIMITS.eventName)) {
      errors.push(`each event must be at most ${LIMITS.eventName} characters`);
    } else {
      events = body.events.map((e) => e.trim()).filter(Boolean);
    }
  }

  if (themeRaw && !THEMES.includes(themeRaw)) errors.push(`theme must be one of: ${THEMES.join(', ')}`);

  if (errors.length) return { error: errors.join('; ') };

  return {
    value: {
      coupleNames,
      weddingDate,
      venue,
      city,
      events,
      packageType,
      specialRequests,
      theme: themeRaw || 'dark'
    }
  };
}

// A saved proposal must be the object the generator returns: the four known
// sections as strings (extra keys are dropped).
function validateProposalContent(proposal) {
  if (!proposal || typeof proposal !== 'object' || Array.isArray(proposal)) {
    return { error: 'No proposal content to save.' };
  }
  const value = {};
  for (const key of PROPOSAL_KEYS) {
    const section = proposal[key];
    if (section === undefined || section === null) {
      value[key] = '';
    } else if (typeof section !== 'string') {
      return { error: `proposal.${key} must be text` };
    } else if (section.length > LIMITS.proposalSection) {
      return { error: `proposal.${key} is too long` };
    } else {
      value[key] = section;
    }
  }
  if (!PROPOSAL_KEYS.some((key) => value[key])) {
    return { error: 'No proposal content to save.' };
  }
  return { value };
}

module.exports = { validateProposalInput, validateProposalContent, LIMITS, PROPOSAL_KEYS };
