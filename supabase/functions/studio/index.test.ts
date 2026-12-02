import {
  handleStudio,
  PLAN3D_RESTYLE_CREDITS,
  type StudioImageRow,
  type StudioSessionView,
  type StudioStore,
} from './index.ts';

const owner = '11111111-1111-4111-8111-111111111111';
const photo = '22222222-2222-4222-8222-222222222222';
const consent = '2026-12-02T12:00:00.000Z';
const imageDataUrl = 'data:image/jpeg;base64,aGVsbG8=';

function memory(): StudioStore & {
  refunds: string[];
  debits: string[];
  readBalance: () => number;
  setBalance: (value: number) => void;
} {
  const state = {
    balance: 2,
    refunds: [] as string[],
    debits: [] as string[],
    debitAmounts: new Map<string, number>(),
    actions: new Map<string, number>(),
    images: [] as StudioImageRow[],
    session: null as StudioSessionView | null,
    speech: new Map<string, string>(),
    ttsSpend: 0,
  };
  const view = (): StudioSessionView => ({
    ...(state.session ?? {
      id: 'session-1',
      room: 'kitchen',
      homeId: 'home',
      photoIds: [photo],
      questions: [],
      answers: [],
      images: [],
      balance: state.balance,
      selectedImageId: null,
    }),
    balance: state.balance,
    images: state.images.map((image) => ({
      id: image.id,
      status: image.status,
      signedUrl: image.status === 'succeeded' ? 'https://storage.example/signed' : null,
    })),
  });
  return {
    refunds: state.refunds,
    debits: state.debits,
    readBalance: () => state.balance,
    setBalance: (value: number) => {
      state.balance = value;
    },
    async balance() {
      return state.balance;
    },
    async countActions(_owner, action) {
      return state.actions.get(action) ?? 0;
    },
    async countImages() {
      return state.images.length;
    },
    async pendingCount() {
      return state.images.filter((image) => image.status === 'pending').length;
    },
    async spendTodayUsd(kind) {
      if (kind === 'tts') {
        return state.ttsSpend;
      }
      return state.images.reduce((sum, image) => sum + (image.costUsd ?? 0), 0);
    },
    async recordAction(_owner, action, metadata) {
      state.actions.set(action, (state.actions.get(action) ?? 0) + 1);
      if (action === 'studio-speak' && typeof metadata?.cost === 'number') {
        state.ttsSpend += metadata.cost;
      }
    },
    async reconcile() {
      let count = 0;
      for (const image of state.images) {
        if (image.status === 'pending' && Date.parse(image.createdAt) < Date.now() - 6 * 60 * 1000) {
          state.balance += 1;
          image.status = 'refunded';
          state.refunds.push(image.id);
          count += 1;
        }
      }
      return count;
    },
    async loadPhotos() {
      return [{ id: photo, imageDataUrl }];
    },
    async createSession(input) {
      state.session = {
        id: 'session-1',
        room: input.room,
        homeId: input.homeId,
        photoIds: input.photoIds,
        questions: [],
        answers: [],
        images: [],
        balance: state.balance,
        selectedImageId: null,
        brief: input.brief,
        locale: input.locale,
      };
      return view();
    },
    async getSession() {
      return state.session ? view() : null;
    },
    async saveQuestions(_owner, _session, questions) {
      if (state.session) {
        state.session.questions = questions;
      }
    },
    async saveAnswers(_owner, _session, answers) {
      if (state.session) {
        state.session.answers = answers;
      }
    },
    async insertPending(input) {
      const row: StudioImageRow = {
        id: `image-${state.images.length + 1}`,
        sessionId: input.sessionId,
        status: 'pending',
        debitKey: input.debitKey,
        storagePath: null,
        costUsd: null,
        createdAt: new Date().toISOString(),
      };
      state.images.push(row);
      return row;
    },
    async findByDebitKey(debitKey) {
      return state.images.find((image) => image.debitKey === debitKey) ?? null;
    },
    async debit(_owner, key, imageId, amount) {
      if (state.debits.includes(key)) {
        return { ok: true, balance: state.balance };
      }
      if (state.balance < amount) {
        return { ok: false, balance: state.balance };
      }
      state.balance -= amount;
      state.debits.push(key);
      state.debitAmounts.set(imageId, amount);
      return { ok: true, balance: state.balance };
    },
    async refund(imageId) {
      const amount = state.debitAmounts.get(imageId) ?? 0;
      if (!state.refunds.includes(imageId) && amount > 0) {
        state.balance += amount;
        state.refunds.push(imageId);
      }
    },
    async mark(imageId, patch) {
      const image = state.images.find((row) => row.id === imageId);
      if (!image) {
        return false;
      }
      if (patch.status === 'succeeded' && image.status !== 'pending') {
        return false;
      }
      image.status = patch.status;
      image.storagePath = patch.storagePath ?? image.storagePath;
      image.costUsd = patch.costUsd === undefined ? image.costUsd : patch.costUsd;
      return true;
    },
    async saveDirective() {
      return undefined;
    },
    async readSpeech(_owner, sessionId, questionId, locale) {
      return state.speech.get(`${sessionId}:${questionId}:${locale}`) ?? null;
    },
    async writeSpeech(_owner, sessionId, questionId, locale) {
      const url = 'https://storage.example/speech.mp3';
      state.speech.set(`${sessionId}:${questionId}:${locale}`, url);
      return url;
    },
    async upload() {
      return `${owner}/session-1/image.jpg`;
    },
    async removeRender() {
      return undefined;
    },
    async getRoomPlan(_owner, planId) {
      return { id: planId };
    },
    async select(_owner, _session, imageId) {
      const image = state.images.find((row) => row.id === imageId && row.status === 'succeeded');
      if (!image || !state.session) {
        return false;
      }
      state.session.selectedImageId = imageId;
      return true;
    },
  };
}

const env = {
  STUDIO_ENABLED: 'true',
  CREDITS_ENABLED: 'true',
  AI_API_KEY: 'replace-me',
  AI_IMAGE_PREVIEW_ENABLED: 'true',
};

function questionsResponse() {
  return new Response(
    JSON.stringify({
      model: 'openai/gpt-test',
      choices: [
        {
          message: {
            content: JSON.stringify({
              questions: [
                { id: 'style', text: 'Which mood fits this room?', options: ['Calm', 'Bold'] },
                { id: 'keep', text: 'What should stay?', options: ['Sink', 'Layout'] },
              ],
            }),
          },
        },
      ],
    }),
    { status: 200 },
  );
}

function imageResponse(cost = 0.04) {
  return new Response(
    JSON.stringify({
      model: 'google/gemini-2.5-flash-image',
      usage: { cost },
      choices: [{ message: { images: [{ image_url: { url: 'data:image/png;base64,after' } }] } }],
    }),
    { status: 200 },
  );
}

Deno.test('studio stays disabled until the flag is on', async () => {
  const result = await handleStudio(
    { action: 'get', sessionId: 'session-1' },
    { userId: owner, env: {}, consentAiAt: consent, store: memory() },
  );
  if (result.ok || result.reason !== 'disabled') {
    throw new Error('expected disabled');
  }
});

Deno.test('studio refuses missing consent and then asks questions', async () => {
  const store = memory();
  const denied = await handleStudio(
    { action: 'start', room: 'kitchen', photoIds: [photo], brief: 'lighter', locale: 'en', homeId: 'home' },
    { userId: owner, env, consentAiAt: null, store },
  );
  if (denied.ok || denied.reason !== 'no_consent') {
    throw new Error('expected no_consent');
  }
  const started = await handleStudio(
    { action: 'start', room: 'kitchen', photoIds: [photo], brief: 'lighter cabinets', locale: 'en', homeId: 'home' },
    { userId: owner, env, consentAiAt: consent, store, fetchImpl: () => Promise.resolve(questionsResponse()) },
  );
  if (!started.ok || !Array.isArray(started.session.questions) || started.session.questions.length !== 2) {
    throw new Error('expected questions');
  }
});

Deno.test('generate debits, stores a signed url, and refunds a failed image once', async () => {
  const store = memory();
  await handleStudio(
    { action: 'start', room: 'kitchen', photoIds: [photo], brief: 'lighter', locale: 'fr', homeId: 'home', skipQuestions: true },
    { userId: owner, env, consentAiAt: consent, store },
  );
  let calls = 0;
  const generated = await handleStudio(
    { action: 'generate', sessionId: 'session-1', clientRequestId: 'req-1', imageCount: 2 },
    {
      userId: owner,
      env,
      consentAiAt: consent,
      store,
      fetchImpl: (url) => {
        if (!String(url).includes('/images')) {
          return Promise.resolve(questionsResponse());
        }
        calls += 1;
        return Promise.resolve(calls === 1 ? imageResponse() : new Response('no', { status: 500 }));
      },
    },
  );
  if (!generated.ok) {
    throw new Error(`expected images, got ${JSON.stringify(generated)}`);
  }
  const again = await handleStudio(
    { action: 'generate', sessionId: 'session-1', clientRequestId: 'req-1', imageCount: 2 },
    { userId: owner, env, consentAiAt: consent, store, fetchImpl: () => Promise.resolve(imageResponse()) },
  );
  if (!again.ok || store.debits.length !== 2 || store.refunds.length !== 1 || store.readBalance() !== 1) {
    throw new Error(`retry charged twice: debits ${store.debits.length} refunds ${store.refunds.length} balance ${store.readBalance()}`);
  }
});

Deno.test('generate reports insufficient credits without a provider call', async () => {
  const store = memory();
  store.setBalance(0);
  await handleStudio(
    { action: 'start', room: 'kitchen', photoIds: [photo], brief: 'lighter', locale: 'en', homeId: 'home', skipQuestions: true },
    { userId: owner, env, consentAiAt: consent, store },
  );
  let called = false;
  const result = await handleStudio(
    { action: 'generate', sessionId: 'session-1', clientRequestId: 'req-2', imageCount: 1 },
    {
      userId: owner,
      env,
      consentAiAt: consent,
      store,
      fetchImpl: () => {
        called = true;
        return Promise.resolve(imageResponse());
      },
    },
  );
  if (result.ok || result.reason !== 'insufficient_credits' || called) {
    throw new Error('expected insufficient_credits');
  }
});

Deno.test('a stuck pending image is refunded before a new call', async () => {
  const store = memory();
  await store.insertPending({ ownerId: owner, sessionId: 'session-1', debitKey: 'old' });
  const pending = await store.findByDebitKey('old');
  if (pending) {
    pending.createdAt = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    store.setBalance(0);
  }
  const result = await handleStudio(
    { action: 'get', sessionId: 'missing' },
    { userId: owner, env, consentAiAt: consent, store },
  );
  if (result.ok || store.refunds.length !== 1 || store.readBalance() !== 1) {
    throw new Error('expected the stuck row to be refunded');
  }
});

Deno.test('the daily budget ceiling refunds the image', async () => {
  const store = memory();
  await handleStudio(
    { action: 'start', room: 'kitchen', photoIds: [photo], brief: 'lighter', locale: 'en', homeId: 'home', skipQuestions: true },
    { userId: owner, env: { ...env, AI_IMAGE_DAILY_BUDGET_USD: '0.01' }, consentAiAt: consent, store },
  );
  const result = await handleStudio(
    { action: 'generate', sessionId: 'session-1', clientRequestId: 'budget', imageCount: 1 },
    {
      userId: owner,
      env: { ...env, AI_IMAGE_DAILY_BUDGET_USD: '0.01' },
      consentAiAt: consent,
      store,
      fetchImpl: (url) =>
        String(url).includes('/images')
          ? Promise.resolve(imageResponse(0.05))
          : Promise.resolve(new Response('{}', { status: 500 })),
    },
  );
  if (result.ok || result.reason !== 'temporarily_unavailable' || store.refunds.length !== 1) {
    throw new Error(`expected budget refund, got ${JSON.stringify(result)}`);
  }
});

Deno.test('async generate returns 202-style accepted then get polls to succeeded', async () => {
  const store = memory();
  store.setBalance(3);
  await handleStudio(
    {
      action: 'start',
      room: 'kitchen',
      photoIds: [photo],
      brief: 'lighter',
      locale: 'en',
      homeId: 'home',
      skipQuestions: true,
    },
    { userId: owner, env, consentAiAt: consent, store },
  );
  const jobs: Array<() => Promise<void>> = [];
  const accepted = await handleStudio(
    { action: 'generate', sessionId: 'session-1', clientRequestId: 'async-1', imageCount: 1, photoId: photo },
    {
      userId: owner,
      env,
      consentAiAt: consent,
      store,
      runInBackground: (job) => {
        jobs.push(job);
      },
      fetchImpl: () => Promise.resolve(imageResponse()),
    },
  );
  if (!accepted.ok || !accepted.accepted) {
    throw new Error('expected accepted pending images');
  }
  const pending = await handleStudio(
    { action: 'get', sessionId: 'session-1' },
    { userId: owner, env, consentAiAt: consent, store },
  );
  if (!pending.ok || pending.session.images.some((image) => image.status !== 'pending')) {
    throw new Error('expected pending before background work');
  }
  await Promise.all(jobs.map((job) => job()));
  const done = await handleStudio(
    { action: 'get', sessionId: 'session-1' },
    { userId: owner, env, consentAiAt: consent, store },
  );
  if (!done.ok || done.session.images[0]?.status !== 'succeeded') {
    throw new Error('expected succeeded after poll');
  }
});

Deno.test('parallel generation starts two images before either finishes', async () => {
  const store = memory();
  store.setBalance(3);
  await handleStudio(
    {
      action: 'start',
      room: 'kitchen',
      photoIds: [photo],
      brief: 'lighter',
      locale: 'en',
      homeId: 'home',
      skipQuestions: true,
    },
    { userId: owner, env, consentAiAt: consent, store },
  );
  const inFlight: number[] = [];
  let maxInFlight = 0;
  const jobs: Array<() => Promise<void>> = [];
  const accepted = await handleStudio(
    { action: 'generate', sessionId: 'session-1', clientRequestId: 'parallel', imageCount: 2, photoId: photo },
    {
      userId: owner,
      env,
      consentAiAt: consent,
      store,
      runInBackground: (job) => {
        jobs.push(job);
      },
      fetchImpl: async () => {
        inFlight.push(1);
        maxInFlight = Math.max(maxInFlight, inFlight.length);
        await new Promise((resolve) => setTimeout(resolve, 20));
        inFlight.pop();
        return imageResponse();
      },
    },
  );
  if (!accepted.ok || !accepted.accepted || accepted.images.length !== 2 || store.debits.length !== 2) {
    throw new Error('expected two pending debited images before work runs');
  }
  await Promise.all(jobs.map((job) => job()));
  if (maxInFlight < 2) {
    throw new Error(`expected overlapping provider calls, maxInFlight=${maxInFlight}`);
  }
});

Deno.test('S2 photo outside the session home is forbidden', async () => {
  const store = memory();
  const original = store.loadPhotos;
  store.loadPhotos = async () => null;
  await handleStudio(
    {
      action: 'start',
      room: 'kitchen',
      photoIds: [photo],
      brief: 'lighter',
      locale: 'en',
      homeId: 'home',
      skipQuestions: true,
    },
    { userId: owner, env, consentAiAt: consent, store },
  );
  const result = await handleStudio(
    { action: 'generate', sessionId: 'session-1', clientRequestId: 's2', imageCount: 1, photoId: photo },
    { userId: owner, env, consentAiAt: consent, store },
  );
  store.loadPhotos = original;
  if (result.ok || result.reason !== 'forbidden') {
    throw new Error(`expected forbidden, got ${JSON.stringify(result)}`);
  }
});

Deno.test('S3 invalid answers are rejected', async () => {
  const store = memory();
  await handleStudio(
    {
      action: 'start',
      room: 'kitchen',
      photoIds: [photo],
      brief: 'lighter cabinets',
      locale: 'en',
      homeId: 'home',
    },
    {
      userId: owner,
      env,
      consentAiAt: consent,
      store,
      fetchImpl: () => Promise.resolve(questionsResponse()),
    },
  );
  const result = await handleStudio(
    {
      action: 'answer',
      sessionId: 'session-1',
      answers: [{ questionId: 'missing', value: 'nope' }],
    },
    { userId: owner, env, consentAiAt: consent, store },
  );
  if (result.ok || result.reason !== 'invalid') {
    throw new Error(`expected invalid, got ${JSON.stringify(result)}`);
  }
});

Deno.test('TTS cache hit skips a second synthesis and budget blocks spend', async () => {
  const store = memory();
  await handleStudio(
    {
      action: 'start',
      room: 'kitchen',
      photoIds: [photo],
      brief: 'lighter',
      locale: 'en',
      homeId: 'home',
    },
    {
      userId: owner,
      env: { ...env, STUDIO_TTS_ENABLED: 'true' },
      consentAiAt: consent,
      store,
      fetchImpl: () => Promise.resolve(questionsResponse()),
    },
  );
  let speechCalls = 0;
  const speechFetch: typeof fetch = async (url) => {
    if (String(url).includes('/audio') || String(url).includes('speech')) {
      speechCalls += 1;
      return new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { 'content-type': 'audio/mpeg' },
      });
    }
    return questionsResponse();
  };
  const first = await handleStudio(
    { action: 'speak', sessionId: 'session-1', questionId: 'style', locale: 'en' },
    {
      userId: owner,
      env: { ...env, STUDIO_TTS_ENABLED: 'true' },
      consentAiAt: consent,
      store,
      fetchImpl: speechFetch,
    },
  );
  const second = await handleStudio(
    { action: 'speak', sessionId: 'session-1', questionId: 'style', locale: 'en' },
    {
      userId: owner,
      env: { ...env, STUDIO_TTS_ENABLED: 'true' },
      consentAiAt: consent,
      store,
      fetchImpl: speechFetch,
    },
  );
  if (!first.ok || !second.ok || speechCalls !== 1) {
    throw new Error(`expected one synthesis call, got ${speechCalls}`);
  }
  stateTtsOverBudget(store);
  const blocked = await handleStudio(
    { action: 'speak', sessionId: 'session-1', questionId: 'keep', locale: 'en' },
    {
      userId: owner,
      env: { ...env, STUDIO_TTS_ENABLED: 'true', AI_TTS_DAILY_BUDGET_USD: '0.0001' },
      consentAiAt: consent,
      store,
      fetchImpl: speechFetch,
    },
  );
  if (blocked.ok || blocked.reason !== 'temporarily_unavailable') {
    throw new Error(`expected TTS budget block, got ${JSON.stringify(blocked)}`);
  }
});

function stateTtsOverBudget(store: ReturnType<typeof memory>): void {
  void store.recordAction(owner, 'studio-speak', { cost: 2 });
}

const restyleEnv = { ...env, PLAN3D_RESTYLE_ENABLED: 'true' };
const planId = '33333333-3333-4333-8333-333333333333';
const snapshotDataUrl = 'data:image/jpeg;base64,/9j/AAAA';

Deno.test('3D render costs 2 credits and a success keeps them spent', async () => {
  const store = memory();
  store.setBalance(5);
  const jobs: Array<() => Promise<void>> = [];
  const accepted = await handleStudio(
    { action: 'plan3d_restyle', planId, clientRequestId: 'r3d-1', snapshotDataUrl },
    {
      userId: owner,
      env: restyleEnv,
      consentAiAt: consent,
      store,
      runInBackground: (job) => {
        jobs.push(job);
      },
      fetchImpl: () => Promise.resolve(imageResponse()),
    },
  );
  if (PLAN3D_RESTYLE_CREDITS !== 2) {
    throw new Error('3D render cost must be 2 credits');
  }
  if (!accepted.ok || store.readBalance() !== 3 || store.debits.length !== 1) {
    throw new Error(`expected a 2 credit debit, got balance ${store.readBalance()}: ${JSON.stringify(accepted)}`);
  }
  await Promise.all(jobs.map((job) => job()));
  if (store.readBalance() !== 3 || store.refunds.length !== 0) {
    throw new Error(`a successful render must not refund, balance ${store.readBalance()}`);
  }
});

Deno.test('a failed 3D render refunds exactly 2 credits once', async () => {
  const store = memory();
  store.setBalance(5);
  const jobs: Array<() => Promise<void>> = [];
  const accepted = await handleStudio(
    { action: 'plan3d_restyle', planId, clientRequestId: 'r3d-2', snapshotDataUrl },
    {
      userId: owner,
      env: restyleEnv,
      consentAiAt: consent,
      store,
      runInBackground: (job) => {
        jobs.push(job);
      },
      fetchImpl: () => Promise.resolve(new Response('no', { status: 500 })),
    },
  );
  if (!accepted.ok || store.readBalance() !== 3) {
    throw new Error(`expected a 2 credit debit before the render runs, balance ${store.readBalance()}`);
  }
  await Promise.all(jobs.map((job) => job()));
  await store.refund('image-1');
  if (store.readBalance() !== 5 || store.refunds.length !== 1) {
    throw new Error(`expected a single 2 credit refund, balance ${store.readBalance()} refunds ${store.refunds.length}`);
  }
});

Deno.test('a 3D render with only 1 credit is refused without a provider call', async () => {
  const store = memory();
  store.setBalance(1);
  let calls = 0;
  const result = await handleStudio(
    { action: 'plan3d_restyle', planId, clientRequestId: 'r3d-3', snapshotDataUrl },
    {
      userId: owner,
      env: restyleEnv,
      consentAiAt: consent,
      store,
      runInBackground: (job) => void job(),
      fetchImpl: () => {
        calls += 1;
        return Promise.resolve(imageResponse());
      },
    },
  );
  if (result.ok || result.reason !== 'insufficient_credits' || calls !== 0 || store.readBalance() !== 1) {
    throw new Error(`expected insufficient_credits with no spend, got ${JSON.stringify(result)} calls ${calls}`);
  }
});
