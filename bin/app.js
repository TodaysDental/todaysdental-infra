import { App, Tags } from 'aws-cdk-lib';
import { ACCOUNT, REGION, SITES } from '../lib/sites.js';
import { WebsiteStack } from '../lib/website-stack.js';

const app = new App();

for (const site of SITES) {
  const stack = new WebsiteStack(app, site.stackName, {
    site,
    env: { account: ACCOUNT, region: REGION },
    description: `${site.domain}: private S3 bucket behind CloudFront`,
    terminationProtection: true,
  });
  Tags.of(stack).add('Project', site.domain);
  Tags.of(stack).add('ManagedBy', 'todaysdental-infra');
}
