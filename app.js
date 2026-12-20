const button = document.querySelector('#connect');
const statusLine = document.querySelector('#status');
const server = 'https://rendezvous.appinventor.mit.edu';
const label = button.querySelector('span');
const chromebook = /\bCrOS\b/.test(navigator.userAgent) || navigator.userAgentData?.platform === 'Chrome OS';
const show = (message, state = 'idle') => {
  statusLine.textContent = message;
  statusLine.dataset.state = state;
  button.dataset.state = state;
};
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let session;
let messages;

async function digest(algorithm, data) {
  const bytes = new Uint8Array(await crypto.subtle.digest(algorithm, data));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function prepare() {
  if (!chromebook) {
    label.textContent = 'Unsupported';
    button.setAttribute('aria-haspopup', 'dialog');
    show('Chromebook required', 'device');
    button.disabled = false;
    return;
  }
  if (!window.isSecureContext || location.protocol === 'file:') {
    throw Error('Use the secure link at https://spstudent1.github.io/ to continue.');
  }
  const [source, preview] = await Promise.all(['project.aia', 'preview.json'].map(
    path => fetch(path, {cache: 'no-store'})
  ));
  if (!source.ok || !preview.ok) throw Error('The browser files are unavailable. Try again later.');
  const payload = await preview.json();
  if (await digest('SHA-256', await source.arrayBuffer()) !== payload.sha256) {
    throw Error('The browser files are out of sync. Refresh in a minute.');
  }
  messages = payload.messages;
  show('Ready to connect', 'ready');
  button.disabled = false;
}

function end(message) {
  const active = session;
  if (!active) return;
  session = null;
  clearTimeout(active.timer);
  active.controller.abort();
  if (active.channel?.readyState === 'open') {
    try { active.channel.send('#DONE#'); } catch {}
  }
  active.peer?.close();
  label.textContent = 'Connect';
  show(message);
}

async function connect(s) {
  const {signal} = s.controller;
  const fail = error => {
    if (session !== s) return;
    console.error(s.stage, error);
    end(error.name === 'TypeError' ? 'Couldn’t connect. Check your network and try again.' : error.message);
  };
  const stage = (name, detail) => {
    s.stage = name;
    show(detail, 'busy');
    clearTimeout(s.timer);
    s.timer = setTimeout(() => fail(Error('Timed out. Close Companion and reconnect.')), 60000);
  };
  async function request(url, body) {
    const response = await fetch(url, {
      signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      ...(body ? {method: 'POST', body: JSON.stringify(body)} : {})
    });
    if (!response.ok) throw Error('The connection service returned an error. Code ' + response.status);
    return response.text();
  }
  try {
    stage('Discovery', 'Choose Open if Chrome asks to launch Companion.');
    const code = Array.from(crypto.getRandomValues(new Uint32Array(6)),
      n => String.fromCharCode(97 + n % 26)).join('');
    window.open('intent://comp/' + code + '#Intent;scheme=aicompanion;package=edu.mit.appinventor.aicompanion3;end');
    const key = await digest('SHA-1', new TextEncoder().encode(code));
    let info;
    while (!info) {
      const result = await request(server + '/rendezvous/' + key);
      if (result.trim()) info = JSON.parse(result);
      else await pause(2000);
    }
    signal.throwIfAborted();
    if (String(info.webrtc) !== 'true') throw Error('Update MIT AI2 Companion and try again.');
    stage('WebRTC', 'Connecting to Companion…');
    const url = new URL(info.rendezvous2 || server + '/rendezvous2/');
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.appinventor.mit.edu')) {
      throw Error('Unexpected signaling address.');
    }
    const iceServers = (info.iceservers || []).map(item => ({
      urls: item.server, username: item.username, credential: item.password
    }));
    const peer = s.peer = new RTCPeerConnection({iceServers});
    const channel = s.channel = peer.createDataChannel('data');
    const post = data => request(url, {key: code + '-s', webrtc: true, ...data});
    let nonce = 0;
    peer.onicecandidate = ({candidate}) => {
      if (candidate && !s.open) post({candidate, nonce: ++nonce}).catch(e => {
        if (!s.open) fail(e);
      });
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'failed') fail(Error('Couldn’t connect. Check your network and try again.'));
    };
    channel.onclose = () => { if (session === s) end('Companion disconnected.'); };
    channel.onerror = () => fail(Error('Connection lost. Reopen Companion and try again.'));
    const send = (id, code) => {
      const frame = '(begin (require <com.google.youngandroid.runtime>) (process-repl-input ' +
        id + ' (begin ' + code + ')))';
      if (frame.length > 15000) throw Error('Project exceeds the single message limit.');
      channel.send(frame);
    };
    channel.onopen = () => {
      if (signal.aborted) return;
      s.open = true;
      stage('Runtime', 'Starting MIT AI2 Browser…');
      try { send(-1, '(AssetFetcher:loadExtensions "[]")'); } catch (error) { fail(error); }
    };
    let next = 0;
    channel.onmessage = event => {
      if (signal.aborted) return;
      try {
        const packet = JSON.parse(event.data);
        if (packet.status !== 'OK') throw Error('Companion rejected the request.');
        for (const item of packet.values) {
          if (item.type === 'error' || item.status === 'NOK') {
            throw Error(item.value || 'Companion reported an error.');
          }
          if (next === 0 && item.type === 'extensionsLoaded') {
            stage('Transfer', 'Loading your browser…');
            send(1, messages[next++]);
          } else if (next && item.type === 'return' && Number(item.blockid) === next && item.status === 'OK') {
            if (next < messages.length) send(next + 1, messages[next++]);
            else {
              clearTimeout(s.timer);
              s.stage = 'Live preview';
              show('Connected. Switch to Companion to start browsing.', 'ready');
              label.textContent = 'Disconnect';
            }
          }
        }
      } catch (error) { fail(error); }
    };
    const offer = await peer.createOffer();
    offer.sdp = offer.sdp.replace('a=extmap-allow-mixed\r\n', '');
    await post({offer});
    await peer.setLocalDescription(offer);
    const seen = new Set();
    while (!s.open && !signal.aborted) {
      await pause(1000);
      if (s.open || signal.aborted) break;
      const data = await request(url.href + code + '-r');
      if (s.open || !data.trim()) continue;
      const records = JSON.parse(data);
      const answer = records.find(r => r.offer?.type === 'answer');
      if (!peer.remoteDescription && answer) await peer.setRemoteDescription(answer.offer);
      if (!peer.remoteDescription) continue;
      for (const record of records) {
        if (s.open) break;
        if (!record.candidate || seen.has(record.nonce)) continue;
        await peer.addIceCandidate(record.candidate);
        seen.add(record.nonce);
      }
    }
  } catch (error) { if (!s.open) fail(error); }
}

const dialog = document.querySelector('dialog');
const link = dialog.querySelector('input');
const feedback = document.querySelector('#copied');
link.value = location.origin + location.pathname;
link.onclick = () => link.select();
document.querySelector('#copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(link.value);
    feedback.textContent = 'Link copied';
  } catch {
    link.focus();
    link.select();
    feedback.textContent = 'Copy the selected link.';
  }
};
dialog.onclick = event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
};

button.onclick = () => {
  if (!chromebook) {
    feedback.textContent = '';
    dialog.showModal();
    return;
  }
  if (session) return end('Close Companion before reconnecting.');
  label.textContent = 'Cancel';
  session = {controller: new AbortController()};
  connect(session);
};
// Intentionally no pagehide/unload handler: closing this site must not kill the
// Companion app. Real MIT App Inventor leaves the Companion running until the
// user disconnects from within it. The Disconnect button above ends the session.
prepare().catch(error => {
  console.error(error);
  show(error.name === 'Error' ? error.message : 'Couldn’t load MIT AI2 Browser. Refresh to try again.');
});
