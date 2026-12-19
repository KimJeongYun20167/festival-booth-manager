'use strict';

window.createFestivalEntryRealtime = function ({ requestAuth, onEntry, onExit, onExitProgress, onExitSignal, onAvailability }) {
  const sdk = 'https://www.gstatic.com/firebasejs/11.10.0/';
  let credentials = null;
  let view = null;
  let lastReceipt = '';
  let appNumber = 0;

  function detach() {
    const previous = view;
    view = null;
    if (previous) {
      clearTimeout(previous.timeout);
      previous.unsubscribe?.();
    }
  }

  function clear() {
    detach();
    const previous = credentials;
    credentials = null;
    lastReceipt = '';
    if (previous?.client) void previous.client.dispose().catch(() => {});
  }

  async function connect(owner) {
    const [config, appSdk, authSdk, dbSdk] = await Promise.all([
      requestAuth(owner.session),
      import(sdk + 'firebase-app.js'),
      import(sdk + 'firebase-auth.js'),
      import(sdk + 'firebase-firestore.js')
    ]);
    if (credentials !== owner || config?.enabled !== true) return null;
    if (!/^[a-f0-9]{64}$/.test(config.uid || '') ||
        !/^[a-z][a-z0-9-]+$/.test(config.projectId || '') ||
        typeof config.apiKey !== 'string' || typeof config.token !== 'string') return null;

    const app = appSdk.initializeApp({
      apiKey: config.apiKey,
      projectId: config.projectId
    }, 'festival-entry-' + (++appNumber));

    try {
      const auth = authSdk.initializeAuth(app, { persistence: authSdk.inMemoryPersistence });
      const signedIn = await authSdk.signInWithCustomToken(auth, config.token);
      if (credentials !== owner || signedIn.user.uid !== config.uid) {
        await appSdk.deleteApp(app);
        return null;
      }
      const db = dbSdk.getFirestore(app);
      const receipt = dbSdk.doc(db, 'studentEntrySignals', config.uid);
      const client = {
        listen: (next, error) => dbSdk.onSnapshot(receipt, { includeMetadataChanges: true }, next, error),
        dispose: () => appSdk.deleteApp(app)
      };
      owner.client = client;
      return client;
    } catch (error) {
      await appSdk.deleteApp(app);
      throw error;
    }
  }

  function fail(current) {
    if (view !== current) return;
    const owner = current.owner;
    // Do not permanently disable realtime after a transient network or auth failure.
    owner.failures++;
    owner.retryAt = Date.now() + Math.min(180000, 20000 * 2 ** Math.min(owner.failures - 1, 4))
      + Math.random() * 5000;
    detach();
    onAvailability();
  }

  function subscribe(owner) {
    const current = { owner, ready: false, receivedServerSnapshot: false, unsubscribe: null, timeout: null };
    view = current;
    current.timeout = setTimeout(() => fail(current), 20000);
    void owner.connection.then(client => {
      if (view !== current) return;
      if (!client) {
        fail(current);
        return;
      }
      current.unsubscribe = client.listen(snapshot => {
        if (view !== current) return;
        const ready = !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites;
        if (ready) {
          clearTimeout(current.timeout);
          owner.failures = 0;
        }
        if (current.ready !== ready) {
          current.ready = ready;
          onAvailability();
        }
        if (!ready) return;
        const initial = !current.receivedServerSnapshot;
        current.receivedServerSnapshot = true;
        const data = snapshot.exists() ? snapshot.data() : null;
        // A confirmed exit is written atomically with visit completion. It can
        // also be the first snapshot after resuming or opening the exit QR.
        if (data?.exitedVisitId) {
          const valid = /^[a-f0-9]{32}$/.test(data.exitedVisitId) &&
            /^club\d{2}$/.test(data.clubId) && Number.isFinite(data.exitedAt?.toMillis?.());
          if (!valid || !onExit?.({ clubId: data.clubId, visitId: data.exitedVisitId })) {
            onExitSignal?.('');
          }
          return;
        }
        // A delete (exit) or different visit (transfer) is a hint, never proof.
        if (!data || /^[a-f0-9]{32}$/.test(data.visitId || '')) {
          onExitSignal?.(data?.visitId || '');
        }
        const exit = data?.exitProgress;
        const expiresAt = exit?.expiresAt?.toMillis?.();
        const validExit = /^[a-f0-9]{32}$/i.test(exit?.visitId || '') && Number.isFinite(expiresAt);
        onExitProgress?.(validExit ? { visitId: exit.visitId, expiresAt } : null);
        const at = data?.enteredAt?.toMillis?.();
        if (!Number.isFinite(at) || !/^club\d{2}$/.test(data.clubId || '')) return;

        const receipt = data.visitId || data.clubId + ':' + at;
        if (lastReceipt === receipt) return;
        lastReceipt = receipt;
        onEntry({ initial, clubId: data.clubId, visitId: data.visitId });
      }, () => fail(current));
    }).catch(() => fail(current));
  }

  function follow(session) {
    if (!session) {
      detach();
      return false;
    }
    const retry = credentials?.session === session && credentials.retryAt > 0;
    if (retry && Date.now() < credentials.retryAt) return false;
    if (credentials?.session !== session || retry) {
      const failures = retry ? credentials.failures : 0;
      clear();
      const owner = { session, connection: null, client: null, retryAt: 0, failures };
      credentials = owner;
      owner.connection = connect(owner).catch(() => null);
    }
    if (!view) subscribe(credentials);
    return Boolean(view?.ready);
  }

  return { follow, clear, supportsExitSignal: true, fallback: () => { if (view) fail(view); } };
};
