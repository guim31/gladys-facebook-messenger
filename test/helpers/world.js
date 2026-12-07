// -----------------------------------------------------------------------------
// The integration wired to the fake Gladys of the SDK and to the fake Graph
// API, on a clock the test moves.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { PAGE_TOKEN, PSIDS, createFakeGraph, createMemoryStore } from './fakeGraph.js';

export const BASE_CONFIG = {
  page_token: PAGE_TOKEN,
  recipients: `Alice = ${PSIDS.alice}; Bob = ${PSIDS.bob}`,
  language: 'en',
};

export async function createWorld({ config = BASE_CONFIG, stored = {}, connect = true } = {}) {
  const clock = { time: new Date('2026-12-07T10:00:00Z') };
  const graph = createFakeGraph({ now: () => clock.time.getTime() });
  const gladys = createFakeGladys({ config });
  const store = createMemoryStore(stored);
  const app = registerHandlers(gladys, {
    request: graph.request,
    store,
    now: () => new Date(clock.time),
  });
  if (connect) {
    await gladys.connect();
  }
  const advance = (ms) => {
    clock.time = new Date(clock.time.getTime() + ms);
  };
  return { gladys, fake: gladys.fake, graph, store, clock, advance, app };
}
