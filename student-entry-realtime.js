'use strict';

window.createFestivalEntryRealtime = function ({ requestAuth, onEntry, onExitProgress, onExitSignal, onAvailability }) {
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
    const config = await requestAuth(owner.session);
    if (credentials !== owner || config?.enabled !== true) return null;
    if (!/^[a-f0-9]{64}$/.test(config.uid || '') ||
        !/^[a-z][a-z0-9-]+$/.test(config.projectId || '') ||
        typeof config.apiKey !== 'string' || typeof config.token !== 'string') return null;

    const [appSdk, authSdk, dbSdk] = await Promise.all([
      import(sdk + 'firebase-app.js'),
      import(sdk + 'firebase-auth.js'),
      import(sdk + 'firebase-firestore.js')
    ]);
    if (credentials !== owner) return null;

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
    current.owner.unavailable = true;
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
        const ready = !snapshot.metadata.fromCache;
        if (ready) clearTimeout(current.timeout);
        if (current.ready !== ready) {
          current.ready = ready;
          onAvailability();
        }
        if (!ready) return;
        const initial = !current.receivedServerSnapshot;
        current.receivedServerSnapshot = true;
        const data = snapshot.exists() ? snapshot.data() : null;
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

        const receipt = data.clubId + ':' + at;
        if (lastReceipt === receipt) return;
        lastReceipt = receipt;
        onEntry({ initial });
      }, () => fail(current));
    }).catch(() => fail(current));
  }

  function follow(session) {
    if (!session) {
      detach();
      return false;
    }
    if (credentials?.session !== session) {
      clear();
      const owner = { session, connection: null, client: null, unavailable: false };
      credentials = owner;
      owner.connection = connect(owner).catch(() => null);
    }
    if (credentials.unavailable) return false;
    if (!view) subscribe(credentials);
    return Boolean(view?.ready);
  }

  return { follow, clear, supportsExitSignal: true, fallback: () => { if (view) fail(view); } };
};
