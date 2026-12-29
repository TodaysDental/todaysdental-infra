// todaysdentalservices.com: /about is page-html/about.html. Unknown addresses
// get the home page with status 200; it shows the Not Found page itself.
import cf from 'cloudfront';

const pages = cf.kvs(); // the pages that exist, written by each deploy

// Old addresses.
const MOVED = {
  '/claims-sending': '/claims-management',
  '/claims-sending/': '/claims-management',
  '/pending-claims-management': '/claims-management',
  '/pending-claims-management/': '/claims-management',
  '/our-story': '/about',
  '/our-story/': '/about',
  '/dental-professionals': '/careers',
  '/dental-professionals/': '/careers',
  '/about.html': '/about',
  '/marketing-setup.html': '/marketing-setup',
  '/credentialing.html': '/credentialing',
  '/strategic-consulting.html': '/strategic-consulting',
  '/BookKeeping.html': '/bookkeeping',
  '/bookkeeping.html': '/bookkeeping',
  '/parternership.html': '/partnership',
};

// Addresses with these endings are files: a missing one is a real 404.
const FILES = ['css', 'gif', 'ico', 'jpg', 'jpeg', 'js', 'png', 'txt', 'svg', 'woff', 'woff2', 'ttf', 'map',
  'json', 'webp', 'pdf', 'md', 'xml', 'mp4', 'webm', 'avif'];

async function handler(event) {
  const request = event.request;
  const uri = request.uri;

  if (Object.prototype.hasOwnProperty.call(MOVED, uri)) {
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: { location: { value: MOVED[uri] + query(request.querystring) } },
    };
  }
  const dot = uri.lastIndexOf('.');
  if (dot !== -1 && FILES.indexOf(uri.slice(dot + 1)) !== -1) return request;

  const known = dot === -1 && uri.slice(-1) !== '/' && uri !== '/index' && uri !== '/404' && (await exists(uri));
  request.uri = known ? '/page-html' + uri + '.html' : '/index.html';
  return request;
}

// When the list cannot be read, the pages must keep working.
async function exists(page) {
  try {
    return await pages.exists(page);
  } catch (error) {
    console.log('Page list: ' + error);
    return true;
  }
}

function query(values) {
  const parts = [];
  for (const name in values) {
    const all = values[name].multiValue || [values[name]];
    for (let i = 0; i < all.length; i++) parts.push(all[i].value === '' ? name : name + '=' + all[i].value);
  }
  return parts.length ? '?' + parts.join('&') : '';
}
