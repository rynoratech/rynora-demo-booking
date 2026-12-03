#!/usr/bin/env node
/**
 * Phase 3A — author + link + publish + execute ONE Login Proof against Reference Booking AUT.
 * Config/authoring only against existing Rynora APIs. Does not modify packages/*.
 *
 * Usage:
 *   RYNORA_EMAIL=… RYNORA_PASSWORD=… node bind/phase3a-login-proof.mjs
 *
 * Optional:
 *   REF_CUSTOMER_EMAIL / REF_CUSTOMER_PASSWORD — AUT credentials (default seed values)
 *   RYNORA_API_URL — default http://127.0.0.1:3001
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STATE_PATH = join(__dirname, 'phase3a-state.local.json');
const BIND_STATE = join(__dirname, 'bind-state.local.json');

const PROJECT_ID = process.env.REF_PROJECT_ID || 'c675cb7e-df8f-4ee7-b87a-4298716f40a9';
const SCENARIO_ID = process.env.REF_SCENARIO_ID || '20df4dc8-9d96-48e9-9d14-610bd37ed970';
const UI_BASE = process.env.REF_UI_BASE || 'http://127.0.0.1:4810';
const RYNORA_API = (process.env.RYNORA_API_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');
const FLOW_NAME = 'Reference Booking — Login (Phase 3A)';

/** Seed defaults for local AUT only — never written into Flow/Scenario/docs as literals in committed artefacts. */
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

const SECRET_EMAIL = 'REF_CUSTOMER_EMAIL';
const SECRET_PASSWORD = 'REF_CUSTOMER_PASSWORD';

function die(msg, code = 1) {
  console.error(`[phase3a] ${msg}`);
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

function loginCanvas(scenarioId, stepIds) {
  const [navId, emailId, passId, clickId, urlId, titleId] = stepIds;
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
        title: 'Wait for post-login navigation',
        target: '',
        value: '2000',
        optional: false,
        fields: {},
        metadata: {},
      },
      {
        id: randomUUID(),
        type: 'assert-url',
        title: 'Assert bookings destination',
        target: 'bookings.html',
        value: 'bookings.html',
        optional: false,
        fields: {},
        metadata: { scenarioStepId: urlId },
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
      phase: '3a',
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
        // try PUT
        const put = await api(`/api/projects/${PROJECT_ID}/variables/${found.id}`, {
          method: 'PUT',
          token,
          body: { value, isSecret: true, name, type: 'string', scope: 'project' },
        });
        if (put.status !== 200) die(`secret update ${name} ${put.status} ${JSON.stringify(put.data)}`);
      }
      console.log(`[phase3a] updated secret ${name}`);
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
          description: 'Reference Booking AUT customer credential (Phase 3A)',
        },
      });
      if (created.status !== 201 && created.status !== 200) {
        die(`secret create ${name} ${created.status} ${JSON.stringify(created.data)}`);
      }
      console.log(`[phase3a] created secret ${name}`);
    }
  }
}

async function authorScenario(token) {
  const stepIds = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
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
      action: 'Assert bookings page URL',
      expectedResult: 'bookings.html',
      stepType: 'automation',
      testData: 'bookings.html',
      automation: { mode: 'automated', action: 'assert', locator: '', screenshot: true },
    },
    {
      id: stepIds[5],
      order: 6,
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
  ];

  const patch = await api(`/api/projects/${PROJECT_ID}/scenarios/${SCENARIO_ID}`, {
    method: 'PATCH',
    token,
    body: {
      status: 'active',
      given: 'A seeded customer account exists',
      when: 'The customer submits valid credentials on /login.html',
      then: 'The session is established and bookings are reachable',
      steps,
    },
  });
  if (patch.status !== 200) die(`scenario patch ${patch.status} ${JSON.stringify(patch.data)}`);
  console.log(`[phase3a] scenario authored status=${patch.data.scenario.status} steps=${patch.data.scenario.steps.length}`);
  return { scenario: patch.data.scenario, stepIds };
}

async function saveFlowCanvas(token, flowId, canvas) {
  const sessionId = `phase3a-${Date.now()}`;
  const lease = await api(`/api/flows/${flowId}/lease`, {
    method: 'POST',
    token,
    body: { holderSessionId: sessionId },
  });
  if (![200, 201].includes(lease.status)) {
    // try takeover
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
      console.log(`[phase3a] flow canvas saved (draft v${draftVersion})`);
      return;
    }
    if (put.status === 409 && put.data?.detail?.currentDraftVersion) {
      draftVersion = put.data.detail.currentDraftVersion;
      console.warn(`[phase3a] draft stale — retry with v${draftVersion}`);
      continue;
    }
    die(`flow put ${put.status} ${JSON.stringify(put.data)}`);
  }
  die('flow put retries exhausted');
}

async function ensureLoginFlow(token, scenarioId, stepIds) {
  const list = await api(`/api/flows?project_id=${PROJECT_ID}&limit=100`, { token });
  const flows = Array.isArray(list.data) ? list.data : list.data?.flows || list.data?.testCases || [];
  const canvas = loginCanvas(scenarioId, stepIds);

  // Prefer a fresh Flow when the prior one's default branch is already merged
  // (publish returns branch_merged and draft cannot promote). Creating with a
  // full canvas_json makes the published snapshot runnable immediately.
  const existing = flows.find((f) => f.name === FLOW_NAME && !f.isArchived && !f.is_archived);
  if (existing) {
    // Soft-archive prior Phase 3A flow to avoid duplicates (name collision).
    const arch = await api(`/api/flows/${existing.id}`, { method: 'DELETE', token });
    console.log(`[phase3a] archive prior flow ${existing.id} status=${arch.status}`);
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
  console.log(`[phase3a] created flow ${flow.id}`);

  // Save via lease so draft/branch stay aligned, then merge/publish.
  await saveFlowCanvas(token, flow.id, canvas);

  const link = await api(`/api/projects/${PROJECT_ID}/scenarios/${SCENARIO_ID}/automation`, {
    method: 'POST',
    token,
    body: { flowId: flow.id },
  });
  if (![200, 201, 409].includes(link.status)) {
    die(`link ${link.status} ${JSON.stringify(link.data)}`);
  }
  console.log('[phase3a] linked Scenario ↔ Flow');

  // Unlink any other automation flows for this scenario (exactly one Login Flow).
  const sc = await api(`/api/projects/${PROJECT_ID}/scenarios/${SCENARIO_ID}`, { token });
  for (const lf of sc.data?.scenario?.linkedFlows || []) {
    if (lf.flowId !== flow.id) {
      await api(`/api/projects/${PROJECT_ID}/scenarios/${SCENARIO_ID}/automation/${lf.flowId}`, {
        method: 'DELETE',
        token,
      });
      console.log(`[phase3a] unlinked prior automation ${lf.flowId}`);
    }
  }

  const pub = await api(`/api/flows/${flow.id}/publish`, { method: 'POST', token, body: {} });
  if (![200, 201].includes(pub.status)) {
    // Create already wrote canvas_json — still runnable if steps present.
    console.warn(`[phase3a] publish ${pub.status} ${JSON.stringify(pub.data)}`);
  } else {
    console.log('[phase3a] published ok');
  }

  // If default branch merged before draft with wait was promoted, merge open branch explicitly.
  const branches = await api(`/api/flows/${flow.id}/branches?include=all`, { token });
  const branchList = branches.data?.branches || [];
  const open = branchList.find((b) => b.state === 'open');
  if (open) {
    const merged = await api(`/api/flows/${flow.id}/branches/${open.id}/merge`, { method: 'POST', token, body: {} });
    console.log(`[phase3a] branch merge ${open.id} status=${merged.status}`);
  }

  const get = await api(`/api/flows/${flow.id}`, { token });
  const steps = get.data?.canvasJson?.steps || [];
  if (steps.length < 6) die(`published canvas incomplete steps=${steps.length}`);
  console.log(
    `[phase3a] canvas steps=${steps.length} types=${steps.map((s) => s.type).join(',')} publishedVersion=${get.data?.publishedVersion}`,
  );
  return get.data;
}

async function execute(token, flowId) {
  const start = await api(`/api/projects/${PROJECT_ID}/scenarios/${SCENARIO_ID}/executions`, {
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
  console.log(`[phase3a] started execution=${start.data.execution.id} runId=${start.data.runId}`);

  // Poll until terminal
  const executionId = start.data.execution.id;
  const runId = start.data.runId;
  let last = start.data.execution;
  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const get = await api(`/api/projects/${PROJECT_ID}/scenarios/executions/${executionId}`, { token });
    if (get.status === 200) {
      last = get.data.execution || get.data;
      console.log(`[phase3a] poll status=${last.status}`);
      if (['passed', 'failed', 'cancelled', 'blocked'].includes(last.status)) break;
    }
  }
  return { execution: last, runId, executionId, flowId, flowName: start.data.flowName };
}

async function verifyProof(token, executionId, runId) {
  const proofRes = await api(`/api/projects/${PROJECT_ID}/scenarios/executions/${executionId}/proof`, { token });
  if (proofRes.status !== 200) die(`proof ${proofRes.status} ${JSON.stringify(proofRes.data)}`);

  // Prefer DB-backed run fetch via flows runs list filter if single-get missing
  let run = null;
  for (const path of [`/api/runs/${runId}`, `/api/flows/runs/${runId}`]) {
    const runRes = await api(path, { token });
    if (runRes.status === 200) {
      run = runRes.data?.run || runRes.data;
      break;
    }
  }
  if (!run) {
    // fallback: query via SQL is not available — use proof + execution only
    console.warn('[phase3a] could not GET run by id — using execution payload');
  }

  const proof = proofRes.data.proof || proofRes.data;
  return { proof, run };
}

async function main() {
  console.log('[phase3a] Login Proof slice');
  const aut = await fetch(`${UI_BASE}/api/health`).catch((e) => ({ ok: false, error: e }));
  if (!aut.ok) die(`AUT not reachable at ${UI_BASE}`);
  console.log('[phase3a] AUT ok');

  const token = await auth();
  await ensureSecrets(token);
  const { scenario, stepIds } = await authorScenario(token);
  const flow = await ensureLoginFlow(token, scenario.id, stepIds);
  const flowId = flow.id;

  // Confirm link
  const sc = await api(`/api/projects/${PROJECT_ID}/scenarios/${SCENARIO_ID}`, { token });
  const linked = sc.data.scenario.linkedFlows || [];
  if (!linked.some((f) => f.flowId === flowId)) die('Scenario not linked to Login Flow');
  console.log('[phase3a] link confirmed', linked.map((f) => f.flowId));

  const result = await execute(token, flowId);
  const { proof, run } = await verifyProof(token, result.executionId, result.runId);

  const stepResults = run?.stepResults || run?.step_results || [];
  const screenshots = (Array.isArray(stepResults) ? stepResults : []).filter((s) => s.screenshotUrl);

  const state = {
    projectId: PROJECT_ID,
    scenarioId: SCENARIO_ID,
    flowId,
    flowName: FLOW_NAME,
    publishedVersion: flow.publishedVersion,
    executionId: result.executionId,
    runId: result.runId,
    executionStatus: result.execution.status,
    ranAgainst: run?.ranAgainst || run?.ran_against,
    screenshotCount: screenshots.length,
    proofIntegrity: proof.evidenceIntegrity?.status,
    proofKind: proof.proofKind,
    evidenceRefs: (proof.steps || []).flatMap((s) => s.evidenceRefs || []),
  };
  writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
  console.log('[phase3a] wrote', STATE_PATH);
  console.log(JSON.stringify(state, null, 2));

  if (result.execution.status !== 'passed') die(`execution not passed: ${result.execution.status}`);
  if (proof.evidenceIntegrity?.status !== 'verified') {
    die(`Proof integrity not verified: ${proof.evidenceIntegrity?.status}`);
  }
  console.log('[phase3a] GO — PROOF path looks verified');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
