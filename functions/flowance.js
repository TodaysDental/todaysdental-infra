// flowance.ai: every page is a folder, /platform/ is platform/index.html.
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var last = uri.slice(uri.lastIndexOf('/') + 1);

  if (last === '') {
    request.uri = uri + 'index.html';
    return request;
  }
  // Never redirect to //something: a browser reads that as another website.
  if (uri.indexOf('//') === 0) return request;

  if (uri === '/index' || uri === '/404') {
    request.uri = uri + '.html';
    return request;
  }
  if (last.indexOf('.') === -1) return redirect(uri + '/', request);
  if (last.slice(-5) === '.html' && last !== 'index.html' && uri !== '/404.html') {
    return redirect(uri.slice(0, -5) + '/', request);
  }
  return request;
}

function redirect(to, request) {
  return {
    statusCode: 301,
    statusDescription: 'Moved Permanently',
    headers: { location: { value: to + query(request.querystring) } },
  };
}

function query(values) {
  var parts = [];
  for (var name in values) {
    var all = values[name].multiValue || [values[name]];
    for (var i = 0; i < all.length; i++) parts.push(all[i].value === '' ? name : name + '=' + all[i].value);
  }
  return parts.length ? '?' + parts.join('&') : '';
}
