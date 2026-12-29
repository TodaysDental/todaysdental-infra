// The three websites. Everything that differs between them is here.

export const ACCOUNT = '851620242036';
export const REGION = 'us-east-1'; // CloudFront only accepts certificates from here

export const SITES = [
  {
    id: 'flowance',
    stackName: 'FlowanceWebsite',
    domain: 'flowance.ai',
    hostedZoneId: 'Z00438841BTHHA1Q3R2CI',
    repo: 'TodaysDental/Flowance',
    routing: 'flowance.js',
    // Unknown addresses: the home page's HTML with status 404. Its script then
    // opens /404.html.
    notFoundPage: '/index.html',
    // false: only the cloudfront.net address answers, for testing.
    // true: flowance.ai and www move here. Follow "Switching a site" in README.md.
    live: true,
  },
  {
    id: 'partners',
    stackName: 'TodaysDentalPartnersWebsite',
    domain: 'todaysdentalpartners.com',
    hostedZoneId: 'Z086591519S6TUO965DKX',
    repo: 'TodaysDental/todaysdentalpartners',
    routing: 'partners.js',
    pageList: true,
    notFoundPage: '/404.html',
    live: false,
  },
  {
    id: 'services',
    stackName: 'TodaysDentalServicesWebsite',
    domain: 'todaysdentalservices.com',
    hostedZoneId: 'Z097058535JOBTRUE6RL2',
    repo: 'TodaysDental/todaysdentalservicesV2',
    routing: 'services.js',
    pageList: true,
    notFoundPage: '/404.html',
    live: false,
  },
];
