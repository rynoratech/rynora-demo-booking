#!/usr/bin/env node
/**
 * Phase 3B — author + link + publish + execute ONE Search Bookings Proof
 * against Reference Booking AUT. Config/authoring only via existing APIs.
 *
 * Usage:
 *   RYNORA_EMAIL=… RYNORA_PASSWORD=… node bind/phase3b-search-proof.mjs
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STATE_PATH = join(__dirname, 'phase3b-state.local.json');
const BIND_STATE = join(__dirname, 'bind-state.local.json');

const PROJECT_ID = process.env.REF_PROJECT_ID || 'c675cb7e-df8f-4ee7-b87a-4298716f40a9';
const DOMAIN_ID = process.env.REF_DOMAIN_ID || '9fffb7ef-031d-4a4d-96ba-5c966313547d';
const LOGIN_SCENARIO_ID = '20df4dc8-9d96-48e9-9d14-610bd37ed970';
const LOGIN_RUN_ID = '7db932ab-938b-423b-a6ef-619ce16ac979';
const UI_BASE = process.env.REF_UI_BASE || 'http://127.0.0.1:4810';
const RYNORA_API = (process.env.RYNORA_API_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');
const FLOW_NAME = 'Reference Booking — Search Bookings (Phase 3B)';
const SCENARIO_TITLE = 'Customer can search bookings by guest name';
const ADA_BOOKING_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ADA_ROW = `[data-testid="booking-row-${ADA_BOOKING_ID}"]`;

const SECRET_EMAIL = 'REF_CUSTOMER_EMAIL';
const SECRET_PASSWORD = 'REF_CUSTOMER_PASSWORD';

function loadAutEnvCredentials() {
  try {
    const envPath = join(__dirname, '../.env');
    if (!existsSync(envPath)) return {};
    const out = {};
    for (const line of readFileSync(envPath, 'utf8').split('\n')) {
      const m = line.match(/^(REF_CUSTOMER_EMAIL|REF_CUSTOMER_PASSWORD)=(.*)$/);
      if (!m) continue;
      out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
    return out;
  } catch {
    return {};
  }
}

const autCreds = loadAutEnvCredentials();
const CUSTOMER_EMAIL = process.env.REF_CUSTOMER_EMAIL || autCreds.REF_CUSTOMER_EMAIL || 'customer@reference.local';
const CUSTOMER_PASSWORD =
  process.env.REF_CUSTOMER_PASSWORD || autCreds.REF_CUSTOMER_PASSWORD || 'CustomerPass123!';

function die(msg, code = 1) {
  console.error(`[phase3b] ${msg}`);
  process.exit(code);
}

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${RYNORA_API}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

async function auth() {
  const email = process.env.RYNORA_EMAIL;
  const password = process.env.RYNORA_PASSWORD;
  if (!email || !password) die('RYNORA_EMAIL and RYNORA_PASSWORD required');
  const login = await api('/api/auth/login', { method: 'POST', body: { email, password } });
  if (login.status !== 200 || !login.data?.token) die(`login failed ${login.status}`);
  return login.data.token;
}

function searchCanvas(scenarioId, stepIds) {
  const [navId, emailId, passId, clickId, titleId, fillSearchId, pressId, rowId] = stepIds;
  return {
    steps: [
      {
        id: randomUUID(),
        type: 'navigate',
        title: 'Open login page',
        target: '/login.html',
        value: '',
        optional: false,
        fields: {},
        metadata: { scenarioStepId: navId },
      },
      {
        id: randomUUID(),
        type: 'type',
        title: 'Enter customer email',
        target: '[data-testid="login-email"]',
        value: `\${SECRET.${SECRET_EMAIL}}`,
        optional: false,
        fields: {},
        metadata: { scenarioStepId: emailId },
      },
      {
        id: randomUUID(),
        type: 'type',
        title: 'Enter customer password',
        target: '[data-testid="login-password"]',
        value: `\${SECRET.${SECRET_PASSWORD}}`,
        optional: false,
        fields: {},
        metadata: { scenarioStepId: passId },
      },
      {
        id: randomUUID(),
        type: 'click',
        title: 'Submit login',
        target: '[data-testid="login-submit"]',
        value: '',
        optional: false,
        fields: {},
        metadata: { scenarioStepId: clickId },
      },
      {
        id: randomUUID(),
        type: 'wait',
        title: 'Wait for bookings page',
        target: '',
        value: '2000',
        optional: false,
        fields: {},
        metadata: {},
      },
      {
        id: randomUUID(),
        type: 'assert',
        title: 'Assert bookings title visible',
        target: '[data-testid="bookings-title"]',
        value: '',
        optional: false,
        fields: { assertion: 'visible' },
        metadata: { scenarioStepId: titleId },
      },
      {
        id: randomUUID(),
        type: 'type',
        title: 'Fill bookings search with Ada',
        target: '[data-testid="bookings-search"]',
        value: 'Ada',
        optional: false,
        fields: {},
        metadata: { scenarioStepId: fillSearchId },
      },
      {
        id: randomUUID(),
        type: 'click',
        title: 'Refresh list to apply search (reads bookings-search value)',
        target: '[data-testid="bookings-refresh"]',
        value: '',
        optional: false,
        fields: {},
        metadata: { scenarioStepId: pressId },
      },
      {
        id: randomUUID(),
        type: 'wait',
        title: 'Wait for search results',
        target: '',
        value: '1500',
        optional: false,
        fields: {},
        metadata: {},
      },
      {
        id: randomUUID(),
        type: 'assert',
        title: 'Assert Ada booking row visible',
        target: ADA_ROW,
        value: '',
        optional: false,
        fields: { assertion: 'visible' },
        metadata: { scenarioStepId: rowId },
      },
    ],
    settings: {
      baseUrl: UI_BASE,
      timeout: 30,
      retries: 0,
      screenshotMode: 'on',
      selfHealing: false,
    },
    metadata: {
      scenarioId,
      phase: '3b',
      mappings: stepIds.map((scenarioStepId, i) => ({
        scenarioStepId,
        automationNodeId: null,
        order: i + 1,
      })),
    },
  };
}

async function ensureSecrets(token) {
  const list = await api(`/api/projects/${PROJECT_ID}/variables`, { token });
  const existing = Array.isArray(list.data?.variables)
    ? list.data.variables
    : Array.isArray(list.data)
      ? list.data
      : [];
  for (const [name, value] of [
    [SECRET_EMAIL, CUSTOMER_EMAIL],
    [SECRET_PASSWORD, CUSTOMER_PASSWORD],
  ]) {
    const found = existing.find((v) => v.name === name);
    if (found) {
      const patch = await api(`/api/projects/${PROJECT_ID}/variables/${found.id}`, {
        method: 'PATCH',
        token,
        body: { value, isSecret: true },
      });
      if (patch.status !== 200) {
        const put = await api(`/api/projects/${PROJECT_ID}/variables/${found.id}`, {
          method: 'PUT',
          token,
          body: { value, isSecret: true, name, type: 'string', scope: 'project' },
        });
        if (put.status !== 200) die(`secret update ${name} ${put.status} ${JSON.stringify(put.data)}`);
      }
      console.log(`[phase3b] updated secret ${name}`);
    } else {
      const created = await api(`/api/projects/${PROJECT_ID}/variables`, {
        method: 'POST',
        token,
        body: {
          name,
          value,
          isSecret: true,
          type: 'string',
          scope: 'project',
          description: 'Reference Booking AUT customer credential (Phase 3B)',
        },
      });
      if (created.status !== 201 && created.status !== 200) {
        die(`secret create ${name} ${created.status} ${JSON.stringify(created.data)}`);
      }
      console.log(`[phase3b] created secret ${name}`);
    }
  }
}

async function ensureBusinessFlow(token) {
  const modules = await api(`/api/projects/${PROJECT_ID}/scenarios/modules`, { token });
  const modList = modules.data?.modules || modules.data || [];
  let reservations = (Array.isArray(modList) ? modList : []).find(
    (m) => String(m.name).toLowerCase() === 'reservations',
  );
  if (!reservations) {
    const created = await api(`/api/projects/${PROJECT_ID}/scenarios/modules`, {
      method: 'POST',
      token,
      body: {
        name: 'Reservations',
        domainId: DOMAIN_ID,
        description: 'Authored module for booking list / search (Phase 3B).',
      },
    });
    if (created.status !== 201) die(`module create ${created.status} ${JSON.stringify(created.data)}`);
    reservations = created.data.module;
    console.log(`[phase3b] created module Reservations ${reservations.id}`);
  } else {
    console.log(`[phase3b] reuse module Reservations ${reservations.id}`);
  }

  const flows = await api(`/api/projects/${PROJECT_ID}/scenarios/flows`, { token });
  const flowList = flows.data?.flows || flows.data || [];
  let searchFlow = (Array.isArray(flowList) ? flowList : []).find(
    (f) => f.moduleId === reservations.id && String(f.name) === 'Search Bookings',
  );
  if (!searchFlow) {
    const created = await api(`/api/projects/${PROJECT_ID}/scenarios/flows`, {
      method: 'POST',
      token,
      body: {
        name: 'Search Bookings',
        moduleId: reservations.id,
        description: 'Customer searches bookings by guest name.',
        criticality: 'high',
      },
    });
    if (created.status !== 201) die(`business flow create ${created.status} ${JSON.stringify(created.data)}`);
    searchFlow = created.data.flow;
    console.log(`[phase3b] created business flow Search Bookings ${searchFlow.id}`);
  } else {
    console.log(`[phase3b] reuse business flow Search Bookings ${searchFlow.id}`);
  }
  return { module: reservations, businessFlow: searchFlow };
}

async function ensureScenario(token, businessFlowId) {
  const list = await api(`/api/projects/${PROJECT_ID}/scenarios?limit=100`, { token });
  const scenarios = list.data?.scenarios || list.data || [];
  const existing = (Array.isArray(scenarios) ? scenarios : []).find((s) => s.title === SCENARIO_TITLE);
  if (existing) {
    console.log(`[phase3b] reuse scenario ${existing.id}`);
    return existing;
  }
  const created = await api(`/api/projects/${PROJECT_ID}/scenarios`, {
    method: 'POST',
    token,
    body: {
      title: SCENARIO_TITLE,
      businessFlowId,
      status: 'active',
      given: 'A seeded customer is signed in and bookings exist including Ada Lovelace',
      when: 'The customer searches bookings by guest name Ada on /bookings.html',
      then: 'The Ada Lovelace booking row is visible in the results',
      steps: [],
    },
  });
  if (created.status !== 201) die(`scenario create ${created.status} ${JSON.stringify(created.data)}`);
  console.log(`[phase3b] created scenario ${created.data.scenario.id}`);
  return created.data.scenario;
}

async function authorScenario(token, scenarioId) {
  const stepIds = Array.from({ length: 8 }, () => randomUUID());
  const steps = [
    {
      id: stepIds[0],
      order: 1,
      kind: 'given',
      action: 'Navigate to /login.html',
      expectedResult: 'Login form is visible',
      stepType: 'automation',
      testData: '/login.html',
      automation: { mode: 'automated', action: 'navigate', locator: '/login.html', screenshot: true },
    },
    {
      id: stepIds[1],
      order: 2,
      kind: 'when',
      action: 'Enter customer email',
      expectedResult: 'Email field populated',
      stepType: 'automation',
      testData: `\${SECRET.${SECRET_EMAIL}}`,
      automation: {
        mode: 'automated',
        action: 'fill',
        locator: '[data-testid="login-email"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[2],
      order: 3,
      kind: 'when',
      action: 'Enter customer password',
      expectedResult: 'Password field populated',
      stepType: 'automation',
      testData: `\${SECRET.${SECRET_PASSWORD}}`,
      automation: {
        mode: 'automated',
        action: 'fill',
        locator: '[data-testid="login-password"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[3],
      order: 4,
      kind: 'when',
      action: 'Click login submit',
      expectedResult: 'Form submitted',
      stepType: 'automation',
      automation: {
        mode: 'automated',
        action: 'click',
        locator: '[data-testid="login-submit"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[4],
      order: 5,
      kind: 'then',
      action: 'Assert bookings-title is visible',
      expectedResult: 'Bookings title visible',
      stepType: 'automation',
      automation: {
        mode: 'automated',
        action: 'assert',
        locator: '[data-testid="bookings-title"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[5],
      order: 6,
      kind: 'when',
      action: 'Fill bookings search with Ada',
      expectedResult: 'Search field shows Ada',
      stepType: 'automation',
      testData: 'Ada',
      automation: {
        mode: 'automated',
        action: 'fill',
        locator: '[data-testid="bookings-search"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[6],
      order: 7,
      kind: 'when',
      action: 'Click bookings refresh to apply search query',
      expectedResult: 'List reloads with Ada filter',
      stepType: 'automation',
      automation: {
        mode: 'automated',
        action: 'click',
        locator: '[data-testid="bookings-refresh"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[7],
      order: 8,
      kind: 'then',
      action: 'Assert Ada booking row is visible',
      expectedResult: `Row ${ADA_BOOKING_ID} visible`,
      stepType: 'automation',
      automation: {
        mode: 'automated',
        action: 'assert',
        locator: ADA_ROW,
        screenshot: true,
      },
    },
  ];

  const patch = await api(`/api/projects/${PROJECT_ID}/scenarios/${scenarioId}`, {
    method: 'PATCH',
    token,
    body: {
      status: 'active',
      given: 'A seeded customer account exists and bookings include Ada Lovelace',
      when: 'The customer signs in and searches bookings by guest name Ada',
      then: 'The Ada Lovelace booking row is visible',
      steps,
    },
  });
  if (patch.status !== 200) die(`scenario patch ${patch.status} ${JSON.stringify(patch.data)}`);
  console.log(
    `[phase3b] scenario authored status=${patch.data.scenario.status} steps=${patch.data.scenario.steps.length}`,
  );
  return { scenario: patch.data.scenario, stepIds };
}

async function saveFlowCanvas(token, flowId, canvas) {
  const sessionId = `phase3b-${Date.now()}`;
  const lease = await api(`/api/flows/${flowId}/lease`, {
    method: 'POST',
    token,
    body: { holderSessionId: sessionId },
  });
  if (![200, 201].includes(lease.status)) {
    const take = await api(`/api/flows/${flowId}/lease/takeover`, {
      method: 'POST',
      token,
      body: { holderSessionId: sessionId },
    });
    if (![200, 201].includes(take.status)) {
      die(`lease ${lease.status}/${take.status} ${JSON.stringify(lease.data)}`);
    }
  }
  const leaseBody = lease.data?.lease || lease.data || {};
  let draftVersion = leaseBody.draftVersion ?? leaseBody.draft_version ?? 1;
  const holder = leaseBody.holderSessionId || sessionId;

  for (let attempt = 0; attempt < 3; attempt++) {
    const put = await api(`/api/flows/${flowId}`, {
      method: 'PUT',
      token,
      body: {
        name: FLOW_NAME,
        canvas_json: canvas,
        expected_draft_version: draftVersion,
        holder_session_id: holder,
      },
    });
    if (put.status === 200) {
      console.log(`[phase3b] flow canvas saved (draft v${draftVersion})`);
      return;
    }
    if (put.status === 409 && put.data?.detail?.currentDraftVersion) {
      draftVersion = put.data.detail.currentDraftVersion;
      console.warn(`[phase3b] draft stale — retry with v${draftVersion}`);
      continue;
    }
    die(`flow put ${put.status} ${JSON.stringify(put.data)}`);
  }
  die('flow put retries exhausted');
}

async function ensureSearchFlow(token, scenarioId, stepIds) {
  const list = await api(`/api/flows?project_id=${PROJECT_ID}&limit=100`, { token });
  const flows = Array.isArray(list.data) ? list.data : list.data?.flows || list.data?.testCases || [];
  const canvas = searchCanvas(scenarioId, stepIds);

  const existing = flows.find((f) => f.name === FLOW_NAME && !f.isArchived && !f.is_archived);
  if (existing) {
    const arch = await api(`/api/flows/${existing.id}`, { method: 'DELETE', token });
    console.log(`[phase3b] archive prior flow ${existing.id} status=${arch.status}`);
  }

  const created = await api('/api/flows', {
    method: 'POST',
    token,
    body: {
      name: FLOW_NAME,
      project_id: PROJECT_ID,
      canvas_json: canvas,
      status: 'DRAFT',
    },
  });
  if (created.status !== 201 && created.status !== 200) {
    die(`flow create ${created.status} ${JSON.stringify(created.data)}`);
  }
  const flow = created.data;
  console.log(`[phase3b] created flow ${flow.id}`);

  await saveFlowCanvas(token, flow.id, canvas);

  const link = await api(`/api/projects/${PROJECT_ID}/scenarios/${scenarioId}/automation`, {
    method: 'POST',
    token,
    body: { flowId: flow.id },
  });
  if (![200, 201, 409].includes(link.status)) {
    die(`link ${link.status} ${JSON.stringify(link.data)}`);
  }
  console.log('[phase3b] linked Scenario ↔ Flow');

  const sc = await api(`/api/projects/${PROJECT_ID}/scenarios/${scenarioId}`, { token });
  for (const lf of sc.data?.scenario?.linkedFlows || []) {
    if (lf.flowId !== flow.id) {
      await api(`/api/projects/${PROJECT_ID}/scenarios/${scenarioId}/automation/${lf.flowId}`, {
        method: 'DELETE',
        token,
      });
      console.log(`[phase3b] unlinked prior automation ${lf.flowId}`);
    }
  }

  const pub = await api(`/api/flows/${flow.id}/publish`, { method: 'POST', token, body: {} });
  if (![200, 201].includes(pub.status)) {
    console.warn(`[phase3b] publish ${pub.status} ${JSON.stringify(pub.data)}`);
  } else {
    console.log('[phase3b] published ok');
  }

  const branches = await api(`/api/flows/${flow.id}/branches?include=all`, { token });
  const branchList = branches.data?.branches || [];
  const open = branchList.find((b) => b.state === 'open');
  if (open) {
    const merged = await api(`/api/flows/${flow.id}/branches/${open.id}/merge`, {
      method: 'POST',
      token,
      body: {},
    });
    console.log(`[phase3b] branch merge ${open.id} status=${merged.status}`);
  }

  const get = await api(`/api/flows/${flow.id}`, { token });
  const steps = get.data?.canvasJson?.steps || [];
  if (steps.length < 8) die(`published canvas incomplete steps=${steps.length}`);
  const types = steps.map((s) => s.type);
  if (!steps.some((s) => String(s.target || '').includes('bookings-search'))) {
    die('published canvas missing bookings-search target');
  }
  if (!steps.some((s) => String(s.target || '').includes('bookings-refresh'))) {
    die('published canvas missing bookings-refresh commit step');
  }
  if (!steps.some((s) => String(s.target || '').includes(ADA_BOOKING_ID))) {
    die('published canvas missing Ada row assert');
  }
  console.log(
    `[phase3b] canvas steps=${steps.length} types=${types.join(',')} publishedVersion=${get.data?.publishedVersion}`,
  );
  return get.data;
}

async function execute(token, scenarioId, flowId) {
  const start = await api(`/api/projects/${PROJECT_ID}/scenarios/${scenarioId}/executions`, {
    method: 'POST',
    token,
    body: {
      kind: 'automation',
      flowId,
      confirmStale: true,
      dispatch: 'now',
      environment: 'local-ref',
      browser: 'chromium',
    },
  });
  if (start.status !== 201) die(`start execution ${start.status} ${JSON.stringify(start.data)}`);
  console.log(`[phase3b] started execution=${start.data.execution.id} runId=${start.data.runId}`);

  const executionId = start.data.execution.id;
  const runId = start.data.runId;
  let last = start.data.execution;
  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const get = await api(`/api/projects/${PROJECT_ID}/scenarios/executions/${executionId}`, { token });
    if (get.status === 200) {
      last = get.data.execution || get.data;
      console.log(`[phase3b] poll status=${last.status}`);
      if (['passed', 'failed', 'cancelled', 'blocked'].includes(last.status)) break;
    }
  }
  return { execution: last, runId, executionId, flowId };
}

async function verifyProof(token, executionId, runId) {
  const proofRes = await api(`/api/projects/${PROJECT_ID}/scenarios/executions/${executionId}/proof`, {
    token,
  });
  if (proofRes.status !== 200) die(`proof ${proofRes.status} ${JSON.stringify(proofRes.data)}`);

  let run = null;
  for (const path of [`/api/runs/${runId}`, `/api/flows/runs/${runId}`]) {
    const runRes = await api(path, { token });
    if (runRes.status === 200) {
      run = runRes.data?.run || runRes.data;
      break;
    }
  }
  return { proof: proofRes.data.proof || proofRes.data, run };
}

async function assertLoginUnchanged(token) {
  const sc = await api(`/api/projects/${PROJECT_ID}/scenarios/${LOGIN_SCENARIO_ID}`, { token });
  if (sc.status !== 200) die(`login scenario missing ${sc.status}`);
  if (sc.data.scenario.title !== 'Customer can log in with valid credentials') {
    die('Login scenario title changed');
  }
  const proof = await api(
    `/api/projects/${PROJECT_ID}/scenarios/executions/a9725246-8563-47ee-adb3-b86e27c2b4de/proof`,
    { token },
  );
  if (proof.status !== 200) die(`login proof fetch ${proof.status}`);
  if (proof.data.proof?.runId !== LOGIN_RUN_ID) die('Login Proof runId changed');
  if (proof.data.proof?.evidenceIntegrity?.status !== 'verified') die('Login Proof no longer verified');
  console.log('[phase3b] Login Proof unchanged (verified)');
}

async function main() {
  console.log('[phase3b] Search Bookings Proof slice');
  const aut = await fetch(`${UI_BASE}/api/health`).catch((e) => ({ ok: false, error: e }));
  if (!aut.ok) die(`AUT not reachable at ${UI_BASE}`);
  console.log('[phase3b] AUT ok');

  const token = await auth();
  await ensureSecrets(token);
  const { businessFlow } = await ensureBusinessFlow(token);
  const scenarioStub = await ensureScenario(token, businessFlow.id);
  const { scenario, stepIds } = await authorScenario(token, scenarioStub.id);
  const flow = await ensureSearchFlow(token, scenario.id, stepIds);
  const flowId = flow.id;

  const sc = await api(`/api/projects/${PROJECT_ID}/scenarios/${scenario.id}`, { token });
  const linked = sc.data.scenario.linkedFlows || [];
  if (!linked.some((f) => f.flowId === flowId)) die('Scenario not linked to Search Flow');

  const result = await execute(token, scenario.id, flowId);
  const { proof, run } = await verifyProof(token, result.executionId, result.runId);
  await assertLoginUnchanged(token);

  const stepResults = run?.stepResults || run?.step_results || [];
  const screenshots = (Array.isArray(stepResults) ? stepResults : []).filter((s) => s.screenshotUrl);
  const stamped = (Array.isArray(stepResults) ? stepResults : []).filter((s) => s.screenshotContentSha256);

  const state = {
    projectId: PROJECT_ID,
    moduleId: businessFlow.moduleId || null,
    businessFlowId: businessFlow.id,
    businessFlowName: 'Search Bookings',
    scenarioId: scenario.id,
    scenarioTitle: SCENARIO_TITLE,
    flowId,
    flowName: FLOW_NAME,
    publishedVersion: flow.publishedVersion,
    executionId: result.executionId,
    runId: result.runId,
    executionStatus: result.execution.status,
    ranAgainst: run?.ranAgainst || run?.ran_against,
    screenshotCount: screenshots.length,
    stampedDigestCount: stamped.length,
    proofIntegrity: proof.evidenceIntegrity?.status,
    proofKind: proof.proofKind,
    adaBookingId: ADA_BOOKING_ID,
    evidenceRefs: (proof.steps || []).flatMap((s) => s.evidenceRefs || []),
  };
  writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);

  if (existsSync(BIND_STATE)) {
    try {
      const bind = JSON.parse(readFileSync(BIND_STATE, 'utf8'));
      bind.phase3b = {
        scenarioId: scenario.id,
        businessFlowId: businessFlow.id,
        flowId,
        runId: result.runId,
        executionId: result.executionId,
        certifiedAt: new Date().toISOString(),
      };
      writeFileSync(BIND_STATE, `${JSON.stringify(bind, null, 2)}\n`);
    } catch {
      /* ignore local bind-state write failures */
    }
  }

  console.log('[phase3b] wrote', STATE_PATH);
  console.log(JSON.stringify(state, null, 2));

  if (result.execution.status !== 'passed') die(`execution not passed: ${result.execution.status}`);
  if (proof.evidenceIntegrity?.status !== 'verified') {
    die(`Proof integrity not verified: ${proof.evidenceIntegrity?.status}`);
  }
  if (proof.proofKind !== 'execution-compose') die(`unexpected proofKind ${proof.proofKind}`);
  console.log('[phase3b] GO — Search Proof path verified');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
