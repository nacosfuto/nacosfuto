(function () {
  var redirected = false;
  var redirectBtn = document.getElementById('redirect-btn');

  function extractRootHost(hostname) {
    var clean = String(hostname || '').toLowerCase().replace(/\.+$/, '');
    var prefixes = ['www.', 'portal.', 'upskill.', 'electra.', 'admin.', 'portal-admin.', 'upskill-admin.', 'electra-admin.'];
    for (var i = 0; i < prefixes.length; i++) {
      if (clean.indexOf(prefixes[i]) === 0 && clean.length > prefixes[i].length) {
        return clean.slice(prefixes[i].length);
      }
    }
    return clean;
  }

  function isAllowedRedirectUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
      var parsed = new URL(rawUrl, window.location.origin);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
      var host = parsed.hostname.toLowerCase();
      var currentHost = window.location.hostname.toLowerCase();
      var currentRoot = extractRootHost(currentHost);
      return (
        host === currentHost ||
        (currentRoot && (host === currentRoot || host.endsWith('.' + currentRoot))) ||
        host === 'nacosfuto.com.ng' || host.endsWith('.nacosfuto.com.ng') ||
        host === 'nacosfuto.org.ng' || host.endsWith('.nacosfuto.org.ng') ||
        host === 'bachs.io' || host.endsWith('.bachs.io') ||
        host === 'localhost' || host === '127.0.0.1'
      );
    } catch {
      return false;
    }
  }

  function doRedirect(targetUrl) {
    if (!targetUrl || redirected) return;
    if (!isAllowedRedirectUrl(targetUrl)) {
      console.warn('Blocked disallowed redirect destination.');
      return;
    }
    redirected = true;
    try {
      window.location.replace(targetUrl);
    } catch {
      window.location.href = targetUrl;
    }
  }

  // 1. Check URL parameters for direct target
  var urlParams = new URLSearchParams(window.location.search);
  var targetParam = urlParams.get('url') || urlParams.get('target');
  if (targetParam) {
    doRedirect(decodeURIComponent(targetParam));
    return;
  }

  // 2. Check localStorage for active gateway redirect payload
  try {
    var cached = localStorage.getItem('nacos_active_gateway_redirect');
    if (cached) {
      var parsed = JSON.parse(cached);
      if (parsed && parsed.checkoutUrl && (Date.now() - (parsed.timestamp || 0) < 60000)) {
        doRedirect(parsed.checkoutUrl);
        return;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  // 3. Listen for postMessage from parent portal window
  window.addEventListener('message', function (event) {
    if (event && event.data && event.data.checkoutUrl) {
      doRedirect(event.data.checkoutUrl);
    }
  });

  // 4. Listen for storage events from parent window
  window.addEventListener('storage', function (e) {
    if (e.key === 'nacos_active_gateway_redirect' && e.newValue) {
      try {
        var val = JSON.parse(e.newValue);
        if (val && val.checkoutUrl) {
          doRedirect(val.checkoutUrl);
        }
      } catch {
    // Ignore storage read errors
  }
    }
  });

  // 5. Fallback timer: If no redirect received after 4 seconds, show subtle manual link if stored & allow-listed
  setTimeout(function () {
    if (!redirected && redirectBtn) {
      try {
        var stored = localStorage.getItem('nacos_active_gateway_redirect');
        if (stored) {
          var p = JSON.parse(stored);
          if (p && p.checkoutUrl && isAllowedRedirectUrl(p.checkoutUrl)) {
            redirectBtn.href = p.checkoutUrl;
            redirectBtn.style.display = 'block';
          }
        }
      } catch {
    // Ignore storage read errors
  }
    }
  }, 4000);
})();
