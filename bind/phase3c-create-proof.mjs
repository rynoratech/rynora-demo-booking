#!/usr/bin/env node
/**
 * Phase 3C — author + link + publish + execute ONE Create Booking Proof
 * against Reference Booking AUT. Config/authoring only via existing APIs.
 *
 * Usage:
 *   RYNORA_EMAIL=… RYNORA_PASSWORD=… node bind/phase3c-create-proof.mjs
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STATE_PATH = join(__dirname, 'phase3c-state.local.json');
const BIND_STATE = join(__dirname, 'bind-state.local.json');

const PROJECT_ID = process.env.REF_PROJECT_ID || 'c675cb7e-df8f-4ee7-b87a-4298716f40a9';
const RESERVATIONS_MODULE_ID = process.env.REF_RESERVATIONS_MODULE_ID || '9943875e-e264-44a0-b600-47f29eb6cf82';
const LOGIN_SCENARIO_ID = '20df4dc8-9d96-48e9-9d14-610bd37ed970';
const LOGIN_RUN_ID = '7db932ab-938b-423b-a6ef-619ce16ac979';
const LOGIN_EXEC_ID = 'a9725246-8563-47ee-adb3-b86e27c2b4de';
const SEARCH_SCENARIO_ID = 'f2a65eda-0c62-4859-8ff6-555bbe374f73';
const SEARCH_RUN_ID = '5477b455-094a-435c-a6c8-0cfd66de7d9c';
const SEARCH_EXEC_ID = 'fc7dfb1e-7dac-48fb-8105-b5091ebdc61e';
const UI_BASE = process.env.REF_UI_BASE || 'http://127.0.0.1:4810';
const RYNORA_API = (process.env.RYNORA_API_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');
const FLOW_NAME = 'Reference Booking — Create Booking (Phase 3C)';
const SCENARIO_TITLE = 'Customer can create a booking';
const BUSINESS_FLOW_NAME = 'Create Booking';

const GUEST_NAME = 'Rynora Phase3C Guest';
const GUEST_EMAIL = 'phase3c.create@example.com';
const ROOM_LABEL = 'Deluxe';
const CHECK_IN = '2027-01-15';
const CHECK_OUT = '2027-01-18';
const NOTES = 'phase3c-create-booking-proof';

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
  console.error(`[phase3c] ${msg}`);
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

function createCanvas(scenarioId, stepIds) {
  const [
    navId,
    emailId,
    passId,
    clickLoginId,
    titleId,
    createLinkId,
    guestNameId,
    guestEmailId,
    roomId,
    checkInId,
    checkOutId,
    notesId,
    submitId,
    urlId,
    detailTitleId,
    detailGuestId,
    detailStatusId,
  ] = stepIds;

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
        metadata: { scenarioStepId: clickLoginId },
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
        type: 'click',
        title: 'Open create booking form',
        target: '[data-testid="bookings-create-link"]',
        value: '',
        optional: false,
        fields: {},
        metadata: { scenarioStepId: createLinkId },
      },
      {
        id: randomUUID(),
        type: 'wait',
        title: 'Wait for booking form',
        target: '',
        value: '1500',
        optional: false,
        fields: {},
        metadata: {},
      },
      {
        id: randomUUID(),
        type: 'type',
        title: 'Fill guest name',
        target: '[data-testid="form-guest-name"]',
        value: GUEST_NAME,
        optional: false,
        fields: {},
        metadata: { scenarioStepId: guestNameId },
      },
      {
        id: randomUUID(),
        type: 'type',
        title: 'Fill guest email',
        target: '[data-testid="form-guest-email"]',
        value: GUEST_EMAIL,
        optional: false,
        fields: {},
        metadata: { scenarioStepId: guestEmailId },
      },
      {
        id: randomUUID(),
        type: 'select',
        title: 'Select room type Deluxe (label)',
        target: '[data-testid="form-room-type"]',
        value: ROOM_LABEL,
        optional: false,
        fields: {},
        metadata: { scenarioStepId: roomId },
      },
      {
        id: randomUUID(),
        type: 'type',
        title: 'Fill check-in date',
        target: '[data-testid="form-check-in"]',
        value: CHECK_IN,
        optional: false,
        fields: {},
        metadata: { scenarioStepId: checkInId },
      },
      {
        id: randomUUID(),
        type: 'type',
        title: 'Fill check-out date',
        target: '[data-testid="form-check-out"]',
        value: CHECK_OUT,
        optional: false,
        fields: {},
        metadata: { scenarioStepId: checkOutId },
      },
      {
        id: randomUUID(),
        type: 'type',
        title: 'Fill notes',
        target: '[data-testid="form-notes"]',
        value: NOTES,
        optional: false,
        fields: {},
        metadata: { scenarioStepId: notesId },
      },
      {
        id: randomUUID(),
        type: 'click',
        title: 'Submit booking form',
        target: '[data-testid="form-submit"]',
        value: '',
        optional: false,
        fields: {},
        metadata: { scenarioStepId: submitId },
      },
      {
        id: randomUUID(),
        type: 'wait',
        title: 'Wait for booking detail',
        target: '',
        value: '2500',
        optional: false,
        fields: {},
        metadata: {},
      },
      {
        id: randomUUID(),
        type: 'assert-url',
        title: 'Assert booking-detail destination',
        target: 'booking-detail.html',
        value: 'booking-detail.html',
        optional: false,
        fields: {},
        metadata: { scenarioStepId: urlId },
      },
      {
        id: randomUUID(),
        type: 'assert',
        title: 'Assert detail title visible',
        target: '[data-testid="detail-title"]',
        value: '',
        optional: false,
        fields: { assertion: 'visible' },
        metadata: { scenarioStepId: detailTitleId },
      },
      {
        id: randomUUID(),
        type: 'assert',
        title: 'Assert detail guest contains Phase3C guest',
        target: '[data-testid="detail-guest"]',
        value: GUEST_NAME,
        optional: false,
        fields: { assertion: 'text-contains', expected: GUEST_NAME },
        metadata: { scenarioStepId: detailGuestId },
      },
      {
        id: randomUUID(),
        type: 'assert',
        title: 'Assert detail status contains confirmed',
        target: '[data-testid="detail-status"]',
        value: 'confirmed',
        optional: false,
        fields: { assertion: 'text-contains', expected: 'confirmed' },
        metadata: { scenarioStepId: detailStatusId },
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
      phase: '3c',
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
      console.log(`[phase3c] updated secret ${name}`);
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
          description: 'Reference Booking AUT customer credential (Phase 3C)',
        },
      });
      if (created.status !== 201 && created.status !== 200) {
        die(`secret create ${name} ${created.status} ${JSON.stringify(created.data)}`);
      }
      console.log(`[phase3c] created secret ${name}`);
    }
  }
}

async function ensureBusinessFlow(token) {
  // Prefer known Reservations module from Phase 3B; do not create a duplicate.
  let moduleId = RESERVATIONS_MODULE_ID;
  const modules = await api(`/api/projects/${PROJECT_ID}/scenarios/modules`, { token });
  if (modules.status === 200) {
    const modList = modules.data?.modules || modules.data || [];
    const reservations = (Array.isArray(modList) ? modList : []).find(
      (m) => m.id === RESERVATIONS_MODULE_ID || String(m.name).toLowerCase() === 'reservations',
    );
    if (reservations) {
      moduleId = reservations.id;
      console.log(`[phase3c] reuse module Reservations ${moduleId}`);
    } else {
      console.warn(`[phase3c] Reservations not in list — using known id ${moduleId}`);
    }
  } else {
    console.warn(`[phase3c] modules list ${modules.status} — using known id ${moduleId}`);
  }

  const flows = await api(`/api/projects/${PROJECT_ID}/scenarios/flows`, { token });
  let createFlow = null;
  if (flows.status === 200) {
    const flowList = flows.data?.flows || flows.data || [];
    createFlow = (Array.isArray(flowList) ? flowList : []).find(
      (f) => f.moduleId === moduleId && String(f.name) === BUSINESS_FLOW_NAME,
    );
  } else {
    console.warn(`[phase3c] flows list ${flows.status} — will create Business Flow`);
  }

  if (!createFlow) {
    const created = await api(`/api/projects/${PROJECT_ID}/scenarios/flows`, {
      method: 'POST',
      token,
      body: {
        name: BUSINESS_FLOW_NAME,
        moduleId,
        description: 'Customer creates a new booking via the booking form.',
        criticality: 'high',
      },
    });
    if (created.status !== 201) die(`business flow create ${created.status} ${JSON.stringify(created.data)}`);
    createFlow = created.data.flow;
    console.log(`[phase3c] created business flow ${BUSINESS_FLOW_NAME} ${createFlow.id}`);
  } else {
    console.log(`[phase3c] reuse business flow ${BUSINESS_FLOW_NAME} ${createFlow.id}`);
  }
  return { moduleId, businessFlow: createFlow };
}

async function ensureScenario(token, businessFlowId) {
  const list = await api(`/api/projects/${PROJECT_ID}/scenarios?limit=100`, { token });
  const scenarios = list.data?.scenarios || list.data || [];
  const existing = (Array.isArray(scenarios) ? scenarios : []).find((s) => s.title === SCENARIO_TITLE);
  if (existing) {
    console.log(`[phase3c] reuse scenario ${existing.id}`);
    return existing;
  }
  const created = await api(`/api/projects/${PROJECT_ID}/scenarios`, {
    method: 'POST',
    token,
    body: {
      title: SCENARIO_TITLE,
      businessFlowId,
      status: 'active',
      given: 'A seeded customer account exists for Reference Booking AUT',
      when: 'The customer signs in and submits a valid new booking on /booking-form.html',
      then: 'The booking detail page shows the guest and confirmed status',
      steps: [],
    },
  });
  if (created.status !== 201) die(`scenario create ${created.status} ${JSON.stringify(created.data)}`);
  console.log(`[phase3c] created scenario ${created.data.scenario.id}`);
  return created.data.scenario;
}

async function authorScenario(token, scenarioId) {
  const stepIds = Array.from({ length: 17 }, () => randomUUID());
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
      action: 'Click create booking link',
      expectedResult: 'Booking form opens',
      stepType: 'automation',
      automation: {
        mode: 'automated',
        action: 'click',
        locator: '[data-testid="bookings-create-link"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[6],
      order: 7,
      kind: 'when',
      action: 'Fill guest name',
      expectedResult: 'Guest name populated',
      stepType: 'automation',
      testData: GUEST_NAME,
      automation: {
        mode: 'automated',
        action: 'fill',
        locator: '[data-testid="form-guest-name"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[7],
      order: 8,
      kind: 'when',
      action: 'Fill guest email',
      expectedResult: 'Guest email populated',
      stepType: 'automation',
      testData: GUEST_EMAIL,
      automation: {
        mode: 'automated',
        action: 'fill',
        locator: '[data-testid="form-guest-email"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[8],
      order: 9,
      kind: 'when',
      action: 'Select room type Deluxe by label',
      expectedResult: 'Room type Deluxe selected',
      stepType: 'automation',
      testData: ROOM_LABEL,
      automation: {
        mode: 'automated',
        action: 'select',
        locator: '[data-testid="form-room-type"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[9],
      order: 10,
      kind: 'when',
      action: 'Fill check-in date',
      expectedResult: 'Check-in populated',
      stepType: 'automation',
      testData: CHECK_IN,
      automation: {
        mode: 'automated',
        action: 'fill',
        locator: '[data-testid="form-check-in"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[10],
      order: 11,
      kind: 'when',
      action: 'Fill check-out date',
      expectedResult: 'Check-out populated',
      stepType: 'automation',
      testData: CHECK_OUT,
      automation: {
        mode: 'automated',
        action: 'fill',
        locator: '[data-testid="form-check-out"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[11],
      order: 12,
      kind: 'when',
      action: 'Fill notes',
      expectedResult: 'Notes populated',
      stepType: 'automation',
      testData: NOTES,
      automation: {
        mode: 'automated',
        action: 'fill',
        locator: '[data-testid="form-notes"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[12],
      order: 13,
      kind: 'when',
      action: 'Click form submit',
      expectedResult: 'Booking saved',
      stepType: 'automation',
      automation: {
        mode: 'automated',
        action: 'click',
        locator: '[data-testid="form-submit"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[13],
      order: 14,
      kind: 'then',
      action: 'Assert booking-detail URL',
      expectedResult: 'booking-detail.html',
      stepType: 'automation',
      testData: 'booking-detail.html',
      automation: {
        mode: 'automated',
        action: 'assert',
        locator: 'booking-detail.html',
        screenshot: true,
      },
    },
    {
      id: stepIds[14],
      order: 15,
      kind: 'then',
      action: 'Assert detail-title is visible',
      expectedResult: 'Detail title visible',
      stepType: 'automation',
      automation: {
        mode: 'automated',
        action: 'assert',
        locator: '[data-testid="detail-title"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[15],
      order: 16,
      kind: 'then',
      action: 'Assert detail-guest contains Phase3C guest name',
      expectedResult: GUEST_NAME,
      stepType: 'automation',
      testData: GUEST_NAME,
      automation: {
        mode: 'automated',
        action: 'assert',
        locator: '[data-testid="detail-guest"]',
        screenshot: true,
      },
    },
    {
      id: stepIds[16],
      order: 17,
      kind: 'then',
      action: 'Assert detail-status contains confirmed',
      expectedResult: 'confirmed',
      stepType: 'automation',
      testData: 'confirmed',
      automation: {
        mode: 'automated',
        action: 'assert',
        locator: '[data-testid="detail-status"]',
        screenshot: true,
      },
    },
  ];

  const patch = await api(`/api/projects/${PROJECT_ID}/scenarios/${scenarioId}`, {
    method: 'PATCH',
    token,
    body: {
      status: 'active',
      given: 'A seeded customer account exists for Reference Booking AUT',
      when: 'The customer signs in and creates a booking with deterministic Phase3C guest data',
      then: 'Booking detail shows Rynora Phase3C Guest with confirmed status',
      steps,
    },
  });
  if (patch.status !== 200) die(`scenario patch ${patch.status} ${JSON.stringify(patch.data)}`);
  console.log(
    `[phase3c] scenario authored status=${patch.data.scenario.status} steps=${patch.data.scenario.steps.length}`,
  );
  return { scenario: patch.data.scenario, stepIds };
}

async function saveFlowCanvas(token, flowId, canvas) {
  const sessionId = `phase3c-${Date.now()}`;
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
      console.log(`[phase3c] flow canvas saved (draft v${draftVersion})`);
      return;
    }
    if (put.status === 409 && put.data?.detail?.currentDraftVersion) {
      draftVersion = put.data.detail.currentDraftVersion;
      console.warn(`[phase3c] draft stale — retry with v${draftVersion}`);
      continue;
    }
    die(`flow put ${put.status} ${JSON.stringify(put.data)}`);
  }
  die('flow put retries exhausted');
}

async function ensureCreateFlow(token, scenarioId, stepIds) {
  const list = await api(`/api/flows?project_id=${PROJECT_ID}&limit=100`, { token });
  const flows = Array.isArray(list.data) ? list.data : list.data?.flows || list.data?.testCases || [];
  const canvas = createCanvas(scenarioId, stepIds);

  const existing = flows.find((f) => f.name === FLOW_NAME && !f.isArchived && !f.is_archived);
  if (existing) {
    const arch = await api(`/api/flows/${existing.id}`, { method: 'DELETE', token });
    console.log(`[phase3c] archive prior flow ${existing.id} status=${arch.status}`);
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
  console.log(`[phase3c] created flow ${flow.id}`);

  await saveFlowCanvas(token, flow.id, canvas);

  const link = await api(`/api/projects/${PROJECT_ID}/scenarios/${scenarioId}/automation`, {
    method: 'POST',
    token,
    body: { flowId: flow.id },
  });
  if (![200, 201, 409].includes(link.status)) {
    die(`link ${link.status} ${JSON.stringify(link.data)}`);
  }
  console.log('[phase3c] linked Scenario ↔ Flow');

  const sc = await api(`/api/projects/${PROJECT_ID}/scenarios/${scenarioId}`, { token });
  for (const lf of sc.data?.scenario?.linkedFlows || []) {
    if (lf.flowId !== flow.id) {
      await api(`/api/projects/${PROJECT_ID}/scenarios/${scenarioId}/automation/${lf.flowId}`, {
        method: 'DELETE',
        token,
      });
      console.log(`[phase3c] unlinked prior automation ${lf.flowId}`);
    }
  }

  const pub = await api(`/api/flows/${flow.id}/publish`, { method: 'POST', token, body: {} });
  if (![200, 201].includes(pub.status)) {
    console.warn(`[phase3c] publish ${pub.status} ${JSON.stringify(pub.data)}`);
  } else {
    console.log('[phase3c] published ok');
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
    console.log(`[phase3c] branch merge ${open.id} status=${merged.status}`);
  }

  const get = await api(`/api/flows/${flow.id}`, { token });
  const steps = get.data?.canvasJson?.steps || [];
  if (steps.length < 17) die(`published canvas incomplete steps=${steps.length}`);
  if (!steps.some((s) => s.type === 'select' && String(s.target || '').includes('form-room-type'))) {
    die('published canvas missing select on form-room-type');
  }
  if (!steps.some((s) => s.type === 'select' && String(s.value || '') === ROOM_LABEL)) {
    die(`published canvas select must use label ${ROOM_LABEL}`);
  }
  if (!steps.some((s) => String(s.target || '').includes('form-submit'))) {
    die('published canvas missing form-submit');
  }
  if (!steps.some((s) => s.type === 'assert-url' || String(s.target || '').includes('booking-detail'))) {
    die('published canvas missing booking-detail URL assert');
  }
  if (!steps.some((s) => String(s.value || '').includes(GUEST_NAME) || String(s.target || '').includes('detail-guest'))) {
    die('published canvas missing guest assert data');
  }
  if (!steps.some((s) => String(s.value || '') === CHECK_IN)) {
    die('published canvas missing check-in test data');
  }
  console.log(
    `[phase3c] canvas steps=${steps.length} publishedVersion=${get.data?.publishedVersion}`,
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
  console.log(`[phase3c] started execution=${start.data.execution.id} runId=${start.data.runId}`);

  const executionId = start.data.execution.id;
  const runId = start.data.runId;
  let last = start.data.execution;
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const get = await api(`/api/projects/${PROJECT_ID}/scenarios/executions/${executionId}`, { token });
    if (get.status === 200) {
      last = get.data.execution || get.data;
      console.log(`[phase3c] poll status=${last.status}`);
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

async function assertPriorProofsUnchanged(token) {
  const loginSc = await api(`/api/projects/${PROJECT_ID}/scenarios/${LOGIN_SCENARIO_ID}`, { token });
  if (loginSc.status !== 200) die(`login scenario missing ${loginSc.status}`);
  if (loginSc.data.scenario.title !== 'Customer can log in with valid credentials') {
    die('Login scenario title changed');
  }
  const loginProof = await api(
    `/api/projects/${PROJECT_ID}/scenarios/executions/${LOGIN_EXEC_ID}/proof`,
    { token },
  );
  if (loginProof.status !== 200) die(`login proof fetch ${loginProof.status}`);
  if (loginProof.data.proof?.runId !== LOGIN_RUN_ID) die('Login Proof runId changed');
  if (loginProof.data.proof?.evidenceIntegrity?.status !== 'verified') {
    die('Login Proof no longer verified');
  }
  console.log('[phase3c] Login Proof unchanged (verified)');

  const searchSc = await api(`/api/projects/${PROJECT_ID}/scenarios/${SEARCH_SCENARIO_ID}`, { token });
  if (searchSc.status !== 200) die(`search scenario missing ${searchSc.status}`);
  if (searchSc.data.scenario.title !== 'Customer can search bookings by guest name') {
    die('Search scenario title changed');
  }
  const searchProof = await api(
    `/api/projects/${PROJECT_ID}/scenarios/executions/${SEARCH_EXEC_ID}/proof`,
    { token },
  );
  if (searchProof.status !== 200) die(`search proof fetch ${searchProof.status}`);
  if (searchProof.data.proof?.runId !== SEARCH_RUN_ID) die('Search Proof runId changed');
  if (searchProof.data.proof?.evidenceIntegrity?.status !== 'verified') {
    die('Search Proof no longer verified');
  }
  console.log('[phase3c] Search Proof unchanged (verified)');
}

async function main() {
  console.log('[phase3c] Create Booking Proof slice');
  const aut = await fetch(`${UI_BASE}/api/health`).catch((e) => ({ ok: false, error: e }));
  if (!aut.ok) die(`AUT not reachable at ${UI_BASE}`);
  console.log('[phase3c] AUT ok');

  const token = await auth();
  await ensureSecrets(token);
  const { moduleId, businessFlow } = await ensureBusinessFlow(token);
  const scenarioStub = await ensureScenario(token, businessFlow.id);
  const { scenario, stepIds } = await authorScenario(token, scenarioStub.id);
  const flow = await ensureCreateFlow(token, scenario.id, stepIds);
  const flowId = flow.id;

  const sc = await api(`/api/projects/${PROJECT_ID}/scenarios/${scenario.id}`, { token });
  const linked = sc.data.scenario.linkedFlows || [];
  if (!linked.some((f) => f.flowId === flowId)) die('Scenario not linked to Create Flow');

  const result = await execute(token, scenario.id, flowId);
  const { proof, run } = await verifyProof(token, result.executionId, result.runId);
  await assertPriorProofsUnchanged(token);

  const stepResults = run?.stepResults || run?.step_results || [];
  const screenshots = (Array.isArray(stepResults) ? stepResults : []).filter((s) => s.screenshotUrl);
  const stamped = (Array.isArray(stepResults) ? stepResults : []).filter((s) => s.screenshotContentSha256);

  const state = {
    projectId: PROJECT_ID,
    moduleId,
    businessFlowId: businessFlow.id,
    businessFlowName: BUSINESS_FLOW_NAME,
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
    guestName: GUEST_NAME,
    guestEmail: GUEST_EMAIL,
    roomLabel: ROOM_LABEL,
    checkIn: CHECK_IN,
    checkOut: CHECK_OUT,
    notes: NOTES,
    successUrlFragment: 'booking-detail.html',
    evidenceRefs: (proof.steps || []).flatMap((s) => s.evidenceRefs || []),
  };
  writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);

  if (existsSync(BIND_STATE)) {
    try {
      const bind = JSON.parse(readFileSync(BIND_STATE, 'utf8'));
      bind.phase3c = {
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

  console.log('[phase3c] wrote', STATE_PATH);
  console.log(JSON.stringify(state, null, 2));

  if (result.execution.status !== 'passed') die(`execution not passed: ${result.execution.status}`);
  if (proof.evidenceIntegrity?.status !== 'verified') {
    die(`Proof integrity not verified: ${proof.evidenceIntegrity?.status}`);
  }
  if (proof.proofKind !== 'execution-compose') die(`unexpected proofKind ${proof.proofKind}`);
  console.log('[phase3c] GO — Create Booking Proof path verified');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
