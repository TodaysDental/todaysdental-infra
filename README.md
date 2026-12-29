# todaysdental-infra

The AWS side of three websites, in CDK (JavaScript). Each one is a private S3
bucket behind CloudFront.

| Site | Stack | Website repo |
|---|---|---|
| flowance.ai | `FlowanceWebsite` | TodaysDental/Flowance |
| todaysdentalpartners.com | `TodaysDentalPartnersWebsite` | TodaysDental/todaysdentalpartners |
| todaysdentalservices.com | `TodaysDentalServicesWebsite` | TodaysDental/todaysdentalservicesV2 |

The website files are not published from here. A push to `main` in a website's
repo builds it and publishes it (`.github/workflows/deploy.yml` there).

All three moved here from Amplify on 2026-12-29. The Amplify apps are kept as a
fallback, with auto-build off, until about 2027-01-12.

## Where things are

| What | File |
|---|---|
| Domains, repos, whether a site is live here | `lib/sites.js` |
| Bucket, CloudFront, certificate, deploy role | `lib/website-stack.js` |
| Which file answers which address, redirects | `functions/` |
| How the sites answered on Amplify, as tests | `test/routing.test.js` |
| Moving a domain's DNS | `scripts/dns.sh` |

A new page needs nothing here: each deploy updates the list of pages itself.

## Setup

Needs Node 22 and an AWS login that is **not** the root user.

    npm install
    npm test
    npx cdk diff FlowanceWebsite      # shows what would change
    npx cdk deploy FlowanceWebsite

Commit the `package-lock.json` that the first `npm install` writes.

## GitHub variables

After the first deploy of a stack, set these in the website's repo: Settings >
Secrets and variables > Actions > **Variables**. None of them is secret. Set
`AWS_DEPLOY_ROLE_ARN` last: it turns the workflow on.

| Variable | Value | Sites |
|---|---|---|
| `SITE_BUCKET` | stack output `SiteBucket` | all |
| `CLOUDFRONT_DISTRIBUTION_ID` | stack output `CloudFrontDistributionId` | all |
| `CLOUDFRONT_PAGES_ARN` | stack output `CloudFrontPagesArn` | Partners, Services |
| `VITE_CALLBACK_API_URL` | copy from Amplify | Partners, Services |
| `VITE_FLOWANCE_CALLBACK_WEBHOOK_URL` | copy from Amplify | Partners |
| `VITE_FLOWANCE_CALLBACK_URL` | copy from Amplify | Services |
| `AWS_DEPLOY_ROLE_ARN` | stack output `AwsDeployRoleArn` | all |

Then run the Deploy workflow and open the stack's `TestAddress`. Until the
switch, a push to `main` publishes to both Amplify and the test address.

Forms may refuse to send from the test address, because the form handlers and
the captcha only accept the real domain.

## Switching a site

One site at a time, at a quiet hour. **The site is down between steps 2 and 4**,
1 to 3 minutes for these three: CloudFront does not let two distributions have the same
domain, and Amplify has its own.

1. Check that the test address is right, that the certificate is issued, and
   that a deploy from GitHub has worked. Set `live: true` for the site in
   `lib/sites.js` and run `npx cdk diff <stack>`: only the domain names, the
   certificate and the TLS version should change.
2. Amplify > the app > Hosting > Custom domains: remove the domain.
3. `npx cdk deploy <stack>`. If it says the domain is already in use, Amplify
   has not let go of it yet: wait a few minutes and deploy again.
4. `scripts/dns.sh <site>` shows the DNS change; add `--apply` to make it. Only
   the main domain and `www` change. Mail and subdomains stay as they are.
5. Check the site, `www`, an old address and a form on the real domain.
6. Amplify > the branch: turn off auto-build. Keep the app for two weeks.

### Going back to Amplify

Set `live: false` and deploy the stack, add the domain to the Amplify app again,
and point the main domain and `www` to the address Amplify gives. The records
from before are in `dns-backup-*.json`, but Amplify may give a new address.

## Differences from Amplify

The addresses, redirects, caching and file types are the same, except:

- **Missing files** (an image or PDF that does not exist): Partners now answers
  404 with its Not Found page, instead of redirecting to it. Services shows its
  Not Found page with the 404, instead of an empty one.
- Files of earlier versions in `assets/` stay online, so a page that was open
  during a deploy keeps working.
- Only GET and HEAD are accepted. The websites use nothing else.
