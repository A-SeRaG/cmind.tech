// Runs before the app's code downloads: applies the saved theme and direction, then draws a
// skeleton shaped like the screen that will replace it (the app, or the login card).
(function () {
  var read = function (k) { try { return JSON.parse(localStorage.getItem(k) || '{}').state || {}; } catch (e) { return {}; } };
  var theme = read('cmind-theme-storage').theme || 'system';
  var dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  var root = document.documentElement;
  if (dark) root.classList.add('dark');
  if (read('cmind-language-storage').isRTL) { root.dir = 'rtl'; root.lang = 'ar'; }
  var signedIn = !!read('cmind-auth-v2').isAuthenticated && !/\/login\/?$/.test(location.pathname);
  var bar = function (style) { return '<div class="b" style="' + style + '"></div>'; };
  var rep = function (n, html) { return new Array(n + 1).join(html); };
  var html = signedIn
    ? '<aside class="boot-side">' + bar('height:40px;margin-bottom:24px') + rep(9, bar('height:34px;margin-bottom:10px')) + '</aside>'
      + '<div class="boot-main"><div class="boot-top"></div><div class="boot-page">' + bar('height:32px;width:220px')
      + bar('height:16px;width:320px;max-width:100%;margin-top:10px')
      + '<div class="boot-cards">' + rep(4, bar('height:96px;border-radius:12px')) + '</div>'
      + rep(5, bar('height:40px;margin-bottom:10px')) + '</div></div>'
    : '<div class="boot-login">' + bar('height:48px;width:48px;border-radius:12px;margin:0 auto 20px') + bar('height:22px;width:60%;margin:0 auto 24px')
      + bar('height:40px;margin-bottom:14px') + bar('height:40px;margin-bottom:22px') + bar('height:40px') + '</div>';
  // Loaded twice: in <head> (theme and direction before first paint) and right after #root (draw).
  var el = document.querySelector('#root > .boot');
  if (el && !el.firstChild) el.innerHTML = html;
})();
