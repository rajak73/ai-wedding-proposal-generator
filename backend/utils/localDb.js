const fs = require('fs/promises');
const path = require('path');

// Local JSON "database" used when MySQL is not reachable (development only;
// on Render the file system is ephemeral). The path can be overridden with
// LOCAL_DB_PATH (used by the tests).
const defaultPath = path.join(__dirname, '..', 'mockDb.json');
const dbPath = () => process.env.LOCAL_DB_PATH || defaultPath;

async function getLocalProposals() {
  try {
    const data = await fs.readFile(dbPath(), 'utf8');
    const dbObj = JSON.parse(data);
    return Array.isArray(dbObj.proposals) ? dbObj.proposals : [];
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('Error reading local proposals file:', error.message);
    }
    return [];
  }
}

// Writes are queued so two concurrent saves can't both read the old file and
// overwrite each other's record (lost update). Each write goes to a temp file
// that is renamed into place, so a crash can't leave half-written JSON.
let writeQueue = Promise.resolve();

function saveLocalProposal(proposal) {
  const run = async () => {
    const proposals = await getLocalProposals();
    proposals.push(proposal);
    const target = dbPath();
    const tmp = `${target}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify({ proposals }, null, 2));
    await fs.rename(tmp, target);
    return proposal;
  };

  const result = writeQueue.then(run, run);
  writeQueue = result.catch((error) => {
    console.error('Error writing local proposals file:', error.message);
  });
  return result;
}

module.exports = {
  getLocalProposals,
  saveLocalProposal
};
