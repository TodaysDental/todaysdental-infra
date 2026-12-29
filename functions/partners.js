// todaysdentalpartners.com: /about is page-html/about.html. Unknown addresses
// go to /404.html.
import cf from 'cloudfront';

const pages = cf.kvs(); // the pages that exist, written by each deploy

async function handler(event) {
  const request = event.request;
  const uri = request.uri;
  const last = uri.slice(uri.lastIndexOf('/') + 1);

  if (uri === '/' || uri === '/index') {
    request.uri = '/index.html';
    return request;
  }
  if (uri === '/404') {
    request.uri = '/404.html';
    return request;
  }
  // Never redirect to //something: a browser reads that as another website.
  if (uri.indexOf('//') === 0) return redirect(302, '/404.html', request);

  if (last === '') {
    const page = uri.slice(0, -1);
    return (await exists(page, false)) ? redirect(301, page, request) : redirect(302, '/404.html', request);
  }
  if (last.indexOf('.') === -1) {
    const page = uri.indexOf('/page-html/') === 0 ? uri.slice(10) : uri;
    if (!(await exists(page, true))) return redirect(301, uri + '/', request);
    request.uri = '/page-html' + page + '.html';
    return request;
  }
  if (last.slice(-5) === '.html' && uri !== '/index.html' && uri !== '/404.html') {
    if (last === 'index.html') return redirect(302, '/404.html', request);
    if (uri.indexOf('/page-html/') === 0 && (await exists(uri.slice(10, -5), true))) return request;
    return redirect(301, uri.slice(0, -5) + '/', request);
  }
  return request;
}

// When the list cannot be read, the pages must keep working: fallback decides.
async function exists(page, fallback) {
  try {
    return await pages.exists(page);
  } catch (error) {
    console.log('Page list: ' + error);
    return fallback;
  }
}

function redirect(status, to, request) {
  return {
    statusCode: status,
    statusDescription: status === 301 ? 'Moved Permanently' : 'Found',
    headers: { location: { value: to + query(request.querystring) } },
  };
}

function query(values) {
  const parts = [];
  for (const name in values) {
    const all = values[name].multiValue || [values[name]];
    for (let i = 0; i < all.length; i++) parts.push(all[i].value === '' ? name : name + '=' + all[i].value);
  }
  return parts.length ? '?' + parts.join('&') : '';
}
