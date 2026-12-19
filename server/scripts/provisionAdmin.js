import 'dotenv/config';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { createMongooseAdminRepos } from '../services/adminRepositories.js';
import { createAdminProvisionService } from '../services/adminProvision.service.js';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (arg.startsWith('--name=')) {
      args.name = arg.slice('--name='.length);
    } else if (arg === '--name') {
      args.name = argv[++i];
    } else if (arg.startsWith('--email=')) {
      args.email = arg.slice('--email='.length);
    } else if (arg === '--email') {
      args.email = argv[++i];
    } else if (arg.startsWith('--password=')) {
      args.password = arg.slice('--password='.length);
    } else if (arg === '--password') {
      args.password = argv[++i];
    }
  }
  return args;
}

function printUsage() {
  console.log(
    [
      'Usage: npm run admin:provision -- --name "<Full Name>" --email "<email>" --password "<password>"',
      '',
      'Supply the password via the ADMIN_PROVISION_PASSWORD environment variable instead of',
      'the --password flag when possible to keep it out of shell history.',
      '',
      'Password requirements: at least 12 characters, with both letters and numbers.',
      'This command has no default credentials and fails if the email already exists.',
    ].join('\n')
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    return;
  }

  const name = args.name;
  const email = args.email;
  const password = args.password || process.env.ADMIN_PROVISION_PASSWORD;

  if (!name || !email || !password) {
    printUsage();
    process.exitCode = 1;
    return;
  }

  if (!env.capabilities.database) {
    logger.error('MONGODB_URI is not configured; cannot provision an administrator.');
    process.exitCode = 1;
    return;
  }

  const conn = await connectDatabase();
  if (!conn.connected) {
    logger.error('Unable to connect to MongoDB Atlas for administrator provisioning.');
    process.exitCode = 1;
    return;
  }

  try {
    const repos = createMongooseAdminRepos();
    const service = createAdminProvisionService({
      adminUserRepo: repos.adminUserRepo,
      auditRepo: repos.auditRepo,
      logger,
    });
    const admin = await service.provisionInitialAdmin({ name, email, password });
    console.log(JSON.stringify({ provisioned: true, admin }, null, 2));
  } finally {
    await disconnectDatabase();
  }
}

main().catch((err) => {
  if (err?.isOperational) {
    logger.error('Administrator provisioning rejected', {
      code: err.code,
      message: err.message,
      details: err.details,
    });
  } else {
    logger.error('Administrator provisioning failed', {
      errorName: err?.name,
      errorCode: err?.code,
    });
  }
  process.exit(1);
});
