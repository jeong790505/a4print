// A4 나눠 인쇄 - 서비스 워커
// 1) 공유 목록에서 넘어온 사진을 받아 앱 화면으로 넘긴다
// 2) 앱 파일을 저장해 두어 인터넷이 끊겨도 열리게 한다
var SHELL = 'a4-shell-v1';
var SHARE = 'a4-share';
var FILES = ['index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

function abs(path) { return new URL(path, self.registration.scope).href; }

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(SHELL).then(function (c) {
      return Promise.all(FILES.map(function (f) { return c.add(abs(f)).catch(function () {}); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(self.clients.claim());
});

async function receiveShare(request) {
  try {
    var form = await request.formData();
    var files = form.getAll('images').filter(function (f) { return f && f.size; });
    var cache = await caches.open(SHARE);
    var old = await cache.keys();
    for (var i = 0; i < old.length; i++) await cache.delete(old[i]);
    for (var j = 0; j < files.length; j++) {
      var f = files[j];
      await cache.put(new Request(abs('shared/' + j)), new Response(f, {
        headers: {
          'Content-Type': f.type || 'image/png',
          'X-Modified': String(f.lastModified || Date.now())
        }
      }));
    }
  } catch (err) {}
  return Response.redirect(abs('index.html?shared=1'), 303);
}

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method === 'POST' && /\/share$/.test(url.pathname)) {
    e.respondWith(receiveShare(e.request));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // 새 버전이 있으면 받아 오고, 인터넷이 안 되면 저장해 둔 것을 쓴다
  e.respondWith(
    fetch(e.request).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(SHELL).then(function (c) { c.put(e.request, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
        return hit || caches.match(abs('index.html'));
      });
    })
  );
});
