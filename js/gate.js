/* ============================================================================
 * KbizLab 강의·수강생 자료실 · 비밀번호 게이트 (화면 잠금)
 *  - 서버 인증이 아니라 "화면을 가리는" 잠금입니다. 그래서 배포 산출물에는
 *    자료 파일 자체를 두지 않습니다(공개 경로에 파일이 없어야 직링크로도 안 받아집니다).
 *  - 비밀번호는 SHA-256 해시로만 두고, 비교도 해시로 합니다(평문 없음).
 *  - 통과하면 sessionStorage 에 표시를 남기되, 표시에는 화면(문서)마다 새로 생기는
 *    로드 ID가 붙습니다. 그래서 같은 화면 안에서만 열린 상태가 유지되고,
 *    새로고침·새 탭·닫기에서는 다시 잠깁니다.
 *  - 5회 틀리면 30초 동안 입력을 막습니다.
 *
 * ── 비밀번호를 바꾸는 방법 (1줄 교체) ─────────────────────────────────────
 *  1) 새 비밀번호의 SHA-256 해시를 구합니다. https 페이지의 브라우저 Console 에서
 *     아래 한 줄을 실행하면 64자리 해시가 찍힙니다.
 *       crypto.subtle.digest('SHA-256', new TextEncoder().encode('새비밀번호'))
 *         .then(b => console.log([...new Uint8Array(b)].map(x => x.toString(16).padStart(2,'0')).join('')))
 *  2) 아래 GATE_HASH 값 한 줄만 위에서 나온 64자리 해시로 바꿉니다.
 *  3) 커밋·push 하면 1~2분 뒤 라이브에 반영됩니다.
 *  ※ 해시는 공개 파일에 들어갑니다. 이 잠금만으로 중요한 정보를 지킬 수는 없습니다.
 * ========================================================================== */
(function () {
  'use strict';

  /* SHA-256(비밀번호). 유료회원존·툴과 같은 비밀번호입니다(평문은 저장하지 않음). */
  var GATE_HASH = 'd324d1deb1be398184ec28b584d9eb905ed44cb956656f9dcbe7f6206d0a6923';

  var KEY_OK = 'kbz-gate-lecture';       // 통과 표시 (sessionStorage · 화면(문서) 단위)
  var KEY_LOAD = 'kbz-gate-load';     // 이번 화면의 로드 ID (새로고침하면 바뀜)
  var KEY_TRY = 'kbz-gate-tries';     // 실패 횟수
  var KEY_LOCK = 'kbz-gate-lock-until'; // 잠금 해제 시각(ms)
  var MAX_TRY = 5, LOCK_MS = 30000;

  var root = document.documentElement;
  var box = document.getElementById('gateScreen');
  var form = document.getElementById('gateForm');
  var input = document.getElementById('gatePw');
  var btn = document.getElementById('gateBtn');
  var msg = document.getElementById('gateMsg');

  function loadId() {
    try { return sessionStorage.getItem(KEY_LOAD) || ''; } catch (e) { return ''; }
  }

  function unlockedNow() {
    try { return sessionStorage.getItem(KEY_OK) === 'ok1:' + loadId(); } catch (e) { return !root.classList.contains('gate-pending'); }
  }

  function open() {
    root.classList.remove('gate-pending');
    if (box && box.parentNode) box.parentNode.removeChild(box);
    document.body.classList.remove('gate-locked-body');
  }

  if (unlockedNow() || !box || !form) {
    if (unlockedNow()) open();
    return;
  }

  /* ── SHA-256 (crypto.subtle 우선, 없으면 내장 구현) ─────────────────── */
  var K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function sha256Bytes(str) {
    var bytes = new TextEncoder().encode(str);
    var len = bytes.length;
    var bitLen = len * 8;
    var withOne = new Uint8Array(((len + 8) >> 6) * 64 + 64);
    withOne.set(bytes);
    withOne[len] = 0x80;
    var hi = Math.floor(bitLen / 4294967296), lo = bitLen >>> 0;
    var end = withOne.length;
    withOne[end - 8] = (hi >>> 24) & 255; withOne[end - 7] = (hi >>> 16) & 255;
    withOne[end - 6] = (hi >>> 8) & 255;  withOne[end - 5] = hi & 255;
    withOne[end - 4] = (lo >>> 24) & 255; withOne[end - 3] = (lo >>> 16) & 255;
    withOne[end - 2] = (lo >>> 8) & 255;  withOne[end - 1] = lo & 255;

    var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var w = new Uint32Array(64);
    for (var i = 0; i < withOne.length; i += 64) {
      for (var t = 0; t < 16; t++) {
        w[t] = (withOne[i + t * 4] << 24) | (withOne[i + t * 4 + 1] << 16) | (withOne[i + t * 4 + 2] << 8) | withOne[i + t * 4 + 3];
      }
      for (t = 16; t < 64; t++) {
        var s0 = (w[t - 15] >>> 7 | w[t - 15] << 25) ^ (w[t - 15] >>> 18 | w[t - 15] << 14) ^ (w[t - 15] >>> 3);
        var s1 = (w[t - 2] >>> 17 | w[t - 2] << 15) ^ (w[t - 2] >>> 19 | w[t - 2] << 13) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (t = 0; t < 64; t++) {
        var S1 = (e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7);
        var ch = (e & f) ^ (~e & g);
        var t1 = (hh + S1 + ch + K[t] + w[t]) >>> 0;
        var S0 = (a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
      h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
    }
    return h;
  }

  function toHex(words) {
    var s = '';
    for (var i = 0; i < words.length; i++) {
      s += ('00000000' + words[i].toString(16)).slice(-8);
    }
    return s;
  }

  function hashCode(pw) {
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(pw)).then(function (buf) {
        var arr = new Uint8Array(buf), out = '';
        for (var i = 0; i < arr.length; i++) out += ('0' + arr[i].toString(16)).slice(-2);
        return out;
      });
    }
    return new Promise(function (resolve) { resolve(toHex(sha256Bytes(pw))); });
  }

  /* ── 시도 횟수·잠금 ──────────────────────────────────────────────── */
  function num(k) { try { return parseInt(sessionStorage.getItem(k) || '0', 10) || 0; } catch (e) { return 0; } }
  function setNum(k, v) { try { sessionStorage.setItem(k, String(v)); } catch (e) {} }

  var tick = null;
  function startLockCountdown(until) {
    if (tick) clearInterval(tick);
    input.disabled = true; btn.disabled = true;
    function draw() {
      var left = Math.ceil((until - Date.now()) / 1000);
      if (left > 0) {
        say('너무 많이 틀렸습니다. ' + left + '초 뒤에 다시 시도해 주세요.', 'err');
      } else {
        clearInterval(tick); tick = null;
        input.disabled = false; btn.disabled = false;
        setNum(KEY_TRY, 0); setNum(KEY_LOCK, 0);
        say('다시 시도할 수 있습니다.', 'info');
        input.focus();
      }
    }
    draw();
    tick = setInterval(draw, 500);
  }

  function say(text, kind) {
    if (!msg) return;
    msg.textContent = text || '';
    msg.className = 'gate-msg' + (kind ? ' is-' + kind : '');
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (btn.disabled) return;

    var lockUntil = num(KEY_LOCK);
    if (lockUntil && Date.now() < lockUntil) { startLockCountdown(lockUntil); return; }

    var pw = (input.value || '');
    if (!pw) { say('비밀번호를 입력해 주세요.', 'err'); input.focus(); return; }

    btn.disabled = true;
    say('확인 중…', 'info');

    hashCode(pw).then(function (hex) {
      if (hex === GATE_HASH) {
        try { sessionStorage.setItem(KEY_OK, 'ok1:' + loadId()); } catch (e) {}
        setNum(KEY_TRY, 0); setNum(KEY_LOCK, 0);
        say('열었습니다.', 'ok');
        open();
        return;
      }
      var n = num(KEY_TRY) + 1;
      setNum(KEY_TRY, n);
      if (n >= MAX_TRY) {
        var until = Date.now() + LOCK_MS;
        setNum(KEY_LOCK, until);
        startLockCountdown(until);
        return;
      }
      btn.disabled = false;
      input.value = '';
      say('비밀번호가 맞지 않습니다. (' + n + '/' + MAX_TRY + '회)', 'err');
      input.focus();
    }).catch(function () {
      btn.disabled = false;
      say('이 브라우저에서는 잠금을 확인할 수 없습니다. https 주소로 열어 주세요.', 'err');
    });
  });

  var lockLeft = num(KEY_LOCK);
  if (lockLeft && Date.now() < lockLeft) {
    startLockCountdown(lockLeft);
  } else {
    input.focus();
  }
})();
