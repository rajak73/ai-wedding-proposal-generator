const crypto = require('crypto');
const { getPool, isMySQLEnabled } = require('../config/db');
const { validateProposalInput, validateProposalContent } = require('../utils/validation');
const { getLocalProposals, saveLocalProposal } = require('../utils/localDb');
const { generateProposalWithGroq } = require('../services/groqService');

async function generateProposal(req, res) {
  try {
    const input = validateProposalInput(req.body);
    if (input.error) {
      return res.status(400).json({ error: input.error });
    }

    const proposalData = await generateProposalWithGroq(input.value);
    res.json(proposalData);
  } catch (error) {
    // Details stay in the server log; the upstream error text is not sent to clients.
    console.error('Generate proposal error:', error.message);

    res.status(502).json({
      error: 'Failed to generate proposal.'
    });
  }
}

function buildProposalRecord(body) {
  const input = validateProposalInput(body);
  if (input.error) return { error: input.error };
  const content = validateProposalContent(body && body.proposal);
  if (content.error) return { error: content.error };

  const { coupleNames, weddingDate, venue, city, events, packageType, specialRequests, theme } = input.value;

  return {
    record: {
      // randomUUID avoids PRIMARY KEY collisions when two saves land in the same millisecond
      id: 'prop_' + crypto.randomUUID(),
      coupleNames: coupleNames || 'Unnamed Couple',
      weddingDate: weddingDate || 'TBD',
      venue: venue || 'Not specified',
      city: city || 'Not specified',
      events: events.length > 0 ? events : ['General Coverage'],
      packageType: packageType || 'Standard',
      specialRequests: specialRequests || '',
      theme,
      proposal: content.value,
      createdAt: new Date().toISOString()
    }
  };
}

async function saveProposal(req, res) {
  try {
    const { record: proposalRecord, error } = buildProposalRecord(req.body);
    if (error) {
      return res.status(400).json({ error });
    }

    if (isMySQLEnabled()) {
      const pool = getPool();

      await pool.query(
        `INSERT INTO proposals
        (id, couple_names, wedding_date, venue, city, events, package_type, special_requests, theme, proposal, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          proposalRecord.id,
          proposalRecord.coupleNames,
          proposalRecord.weddingDate,
          proposalRecord.venue,
          proposalRecord.city,
          JSON.stringify(proposalRecord.events),
          proposalRecord.packageType,
          proposalRecord.specialRequests,
          proposalRecord.theme,
          JSON.stringify(proposalRecord.proposal),
          proposalRecord.createdAt
        ]
      );
    } else {
      await saveLocalProposal(proposalRecord);
    }

    res.status(201).json(proposalRecord);
  } catch (error) {
    console.error('Error saving proposal:', error);

    res.status(500).json({
      error: 'Failed to save proposal to database.'
    });
  }
}

async function getProposals(req, res) {
  try {
    let proposalsList = [];

    if (isMySQLEnabled()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM proposals ORDER BY created_at DESC');

      proposalsList = rows.map((row) => {
        let parsedEvents = [];

        try {
          parsedEvents = JSON.parse(row.events);
        } catch (error) {
          parsedEvents = typeof row.events === 'string' ? row.events.split(',') : row.events;
        }

        let parsedProposal = {};

        try {
          parsedProposal = JSON.parse(row.proposal);
        } catch (error) {
          parsedProposal = row.proposal;
        }

        return {
          id: row.id,
          coupleNames: row.couple_names,
          weddingDate: row.wedding_date,
          venue: row.venue,
          city: row.city,
          events: parsedEvents,
          packageType: row.package_type,
          specialRequests: row.special_requests,
          theme: row.theme,
          proposal: parsedProposal,
          createdAt: row.created_at
        };
      });
    } else {
      proposalsList = await getLocalProposals();
      proposalsList.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    }

    res.json(proposalsList);
  } catch (error) {
    console.error('Error fetching proposals:', error);

    res.status(500).json({
      error: 'Failed to retrieve proposal history.'
    });
  }
}

module.exports = {
  buildProposalRecord,
  generateProposal,
  saveProposal,
  getProposals
};