#!/usr/bin/env node
/**
 * Phase 2 — bind Reference Booking AUT to Rynora using EXISTING APIs only.
 *
 * Does NOT modify Rynora packages.
 * Does NOT invent Knowledge Domain/Module/Flow from AUT analysis.
 * Optionally authors ONE Domain → Module → Business Flow → Scenario chain
 * via normal structure APIs to prove the relationship (flag: --author-proof).
 *
 * Usage:
 *   RYNORA_EMAIL=... RYNORA_PASSWORD=... node bind/bind-to-rynora.mjs
 *   node bind/bind-to-rynora.mjs --author-proof
 *   node bind/bind-to-rynora.mjs --write-datasource-example
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const AUT_ROOT = resolve(__dirname, '..');
const REPO_ROOT = resolve(AUT_ROOT, '../..');
const STATE_PATH = join(__dirname, 'bind-state.local.json');

const PROJECT_NAME = 'Reference Booking AUT';
const QD_ENV = 'local-ref';
const UI_BASE = process.env.REF_UI_BASE || 'http://127.0.0.1:4810';
const API_BASE = process.env.REF_API_BASE || 'http://127.0.0.1:4810/api';
const RYNORA_API = (process.env.RYNORA_API_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');

const args = new Set(process.argv.slice(2));
const authorProof = args.has('--author-proof');
const writeDsExample = args.has('--write-datasource-example');

function die(msg, code = 1) {
  console.error(`[bind] ${msg}`);
  process.exit(code);
}

function gitSha() {
  const r = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' });
  if (r.status !== 0) return null;
  return (r.stdout || '').trim() || null;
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

async function ensureAuth() {
  const email = process.env.RYNORA_EMAIL || `ref-booking-bind-${Date.now()}@rynora-local.test`;
  const password = process.env.RYNORA_PASSWORD || 'RefBookingBind123!';

  let login = await api('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  if (login.status === 200 && login.data?.token) {
    return { token: login.data.token, email, created: false };
  }

  const reg = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Reference Booking Binder', email, password },
  });
  if (reg.status >= 200 && reg.status < 300 && reg.data?.token) {
    return { token: reg.data.token, email, created: true };
  }

  // Some installs require login after register without returning token.
  login = await api('/api/auth/login', { method: 'POST', body: { email, password } });
  if (login.status === 200 && login.data?.token) {
    return { token: login.data.token, email, created: true };
  }

  die(`auth failed register=${reg.status} login=${login.status} ${JSON.stringify(reg.data || login.data)}`);
}

async function ensureProject(token) {
  const list = await api('/api/flows/projects/list', { token });
  const projects = Array.isArray(list.data) ? list.data : list.data?.projects || [];
  const existing = Array.isArray(projects)
    ? projects.find((p) => p.name === PROJECT_NAME && !p.deleted_at)
    : null;
  if (existing) {
    console.log(`[bind] reuse project ${existing.id}`);
    return existing;
  }

  const created = await api('/api/flows/projects/create', {
    method: 'POST',
    token,
    body: {
      name: PROJECT_NAME,
      description:
        'Dedicated Rynora project for the external Reference Booking AUT (validation/reference-booking). Not scale-demo. Not Pilot.',
      type: 'web',
    },
  });
  if (created.status !== 201 && created.status !== 200) {
    die(`project create failed ${created.status} ${JSON.stringify(created.data)}`);
  }
  const project = created.data;
  console.log(`[bind] created project ${project.id}`);
  return project;
}

async function ensureWorkspace(token, projectId) {
  const list = await api(`/api/projects/${projectId}/source-repos/workspaces/list`, { token });
  const workspaces = list.data?.workspaces || [];
  const rootPath = AUT_ROOT;
  const found = workspaces.find((w) => w.rootPath === rootPath || w.label === 'reference-booking');
  if (found) {
    console.log(`[bind] reuse workspace ${found.id}`);
    return found;
  }
  const created = await api(`/api/projects/${projectId}/source-repos/workspaces`, {
    method: 'POST',
    token,
    body: {
      label: 'reference-booking',
      rootPath,
    },
  });
  if (created.status !== 201 && created.status !== 200) {
    die(`workspace create failed ${created.status} ${JSON.stringify(created.data)}`);
  }
  console.log(`[bind] registered workspace rootPath=${rootPath}`);
  return created.data.workspace;
}

async function saveEnvironments(token, projectId) {
  const config = {
    environments: [
      {
        id: 'local-ref',
        name: 'Local Ref (Reference Booking AUT)',
        color: '#0f766e',
        isDefault: true,
        variables: [
          { key: 'base_url', value: UI_BASE, isSecret: false, scope: 'environment' },
          { key: 'api_url', value: API_BASE, isSecret: false, scope: 'environment' },
          { key: 'qd_environment', value: QD_ENV, isSecret: false, scope: 'environment' },
        ],
      },
    ],
    activeEnvironmentId: 'local-ref',
    projectVariables: [],
  };
  const res = await api(`/api/flows/environments/${projectId}`, {
    method: 'PUT',
    token,
    body: config,
  });
  if (res.status !== 200) die(`environments save failed ${res.status} ${JSON.stringify(res.data)}`);
  console.log(`[bind] saved editor environment local-ref (base_url=${UI_BASE}, api_url=${API_BASE})`);
  console.log(`[bind] QD/Current Build environment string to use later: ${QD_ENV}`);
}

async function reanalyzeKnowledge(token, projectId) {
  const res = await api(`/api/projects/${projectId}/knowledge/reanalyze`, {
    method: 'POST',
    token,
  });
  if (res.status !== 200) {
    console.warn(`[bind] reanalyze status ${res.status} — trying overview compose`);
  }
  const overview = await api(`/api/projects/${projectId}/knowledge/overview`, { token });
  if (overview.status !== 200) die(`knowledge overview failed ${overview.status}`);
  return overview.data;
}

async function createLinkedScenario(token, projectId, businessFlowId) {
  const scenarioRes = await api(`/api/projects/${projectId}/scenarios`, {
    method: 'POST',
    token,
    body: {
      title: 'Customer can log in with valid credentials',
      businessFlowId,
      description: 'Representative scenario proving Business Flow → Scenario FK (authored).',
      given: 'A seeded customer account exists',
      when: 'The customer submits valid credentials on /login.html',
      then: 'The session is established and bookings are reachable',
      tags: ['reference-booking', 'authored-proof'],
      priority: 'high',
      status: 'draft',
    },
  });
  if (scenarioRes.status !== 201) {
    die(`scenario create ${scenarioRes.status} ${JSON.stringify(scenarioRes.data)}`);
  }
  return scenarioRes.data.scenario?.id || scenarioRes.data.id;
}

async function authorProofChain(token, projectId, overview) {
  const existingFlow = overview?.flowPreview?.[0] || overview?.structurePreview?.domains?.[0]?.modules?.[0]?.flows?.[0];
  const existingScenarioCount = existingFlow?.scenarioCount ?? 0;

  if (existingFlow?.id && existingScenarioCount === 0) {
    const scenarioId = await createLinkedScenario(token, projectId, existingFlow.id);
    console.log('[bind] linked ONE scenario to existing Business Flow (not Knowledge-derived)');
    return {
      domainId: overview.structurePreview?.domains?.[0]?.id || null,
      moduleId: overview.structurePreview?.domains?.[0]?.modules?.[0]?.id || null,
      businessFlowId: existingFlow.id,
      scenarioId,
    };
  }

  if ((overview?.structurePreview?.domainCount || 0) > 0 && existingScenarioCount > 0) {
    console.log('[bind] structure + scenario already present — skip --author-proof create');
    return {
      domainId: overview.structurePreview.domains[0].id,
      moduleId: overview.structurePreview.domains[0].modules[0].id,
      businessFlowId: existingFlow.id,
      scenarioId: null,
      reused: true,
    };
  }

  const domainRes = await api(`/api/projects/${projectId}/scenarios/domains`, {
    method: 'POST',
    token,
    body: {
      name: 'Bookings',
      description: 'Authored proof Domain for Reference Booking AUT (not auto-discovered).',
    },
  });
  if (domainRes.status !== 201) die(`domain create ${domainRes.status} ${JSON.stringify(domainRes.data)}`);
  const domainId = domainRes.data.domain.id;

  const moduleRes = await api(`/api/projects/${projectId}/scenarios/modules`, {
    method: 'POST',
    token,
    body: {
      name: 'Authentication',
      domainId,
      description: 'Authored proof Module (not auto-discovered).',
    },
  });
  if (moduleRes.status !== 201) die(`module create ${moduleRes.status}`);
  const moduleId = moduleRes.data.module.id;

  const flowRes = await api(`/api/projects/${projectId}/scenarios/flows`, {
    method: 'POST',
    token,
    body: {
      name: 'Login',
      moduleId,
      description: 'Customer signs in to Reference Booking AUT.',
      criticality: 'high',
    },
  });
  if (flowRes.status !== 201) die(`business flow create ${flowRes.status}`);
  const businessFlowId = flowRes.data.flow.id;

  const scenarioId = await createLinkedScenario(token, projectId, businessFlowId);
  console.log('[bind] authored proof chain Domain→Module→Flow→Scenario (not Knowledge-derived)');
  return { domainId, moduleId, businessFlowId, scenarioId };
}

async function ensureSmokeFlow(token, projectId) {
  let prior = null;
  if (existsSync(STATE_PATH)) {
    try {
      prior = JSON.parse(readFileSync(STATE_PATH, 'utf8'));
    } catch {
      prior = null;
    }
  }
  if (prior?.smokeFlowId) {
    const existing = await api(`/api/flows/${prior.smokeFlowId}`, { token });
    if (existing.status === 200) {
      console.log(`[bind] reuse smoke automation flow ${prior.smokeFlowId} (baseUrl config only)`);
      return existing.data;
    }
  }

  const created = await api('/api/flows', {
    method: 'POST',
    token,
    body: {
      name: 'Reference Booking — Login smoke (config only)',
      project_id: projectId,
      canvas_json: {
        steps: [
          {
            id: 'step-1',
            type: 'navigate',
            title: 'Open login',
            target: '/login.html',
          },
        ],
        settings: {
          baseUrl: UI_BASE,
          timeout: 30000,
          retries: 0,
          screenshotMode: 'on-failure',
          selfHealing: false,
        },
      },
    },
  });
  if (created.status !== 201 && created.status !== 200) {
    console.warn(`[bind] smoke flow create skipped/failed ${created.status}`);
    return null;
  }
  console.log(`[bind] smoke automation flow created with settings.baseUrl=${UI_BASE} (not executed)`);
  return created.data;
}

function writeDatasourceExample(projectId) {
  const example = [
    {
      id: 'ref-booking-local',
      projectId: '<Reference Booking AUT project uuid>',
      name: 'Reference Booking AUT Postgres',
      kind: 'postgres',
      host: '127.0.0.1',
      port: 55433,
      database: 'ref_booking',
      user: 'refbooking',
      passwordSecretRef: 'REF_BOOKING_DB_PASSWORD',
    },
  ];
  const out = join(__dirname, 'datasources.example.json');
  writeFileSync(out, `${JSON.stringify(example, null, 2)}\n`);
  console.log(`[bind] wrote ${out}`);
  console.log('[bind] To activate on runner: copy into ~/.rynora/datasources.json and set project secret REF_BOOKING_DB_PASSWORD');
  console.log('[bind] Do NOT commit real passwords.');

  if (writeDsExample) {
    const homePath = join(homedir(), '.rynora', 'datasources.json');
    mkdirSync(dirname(homePath), { recursive: true });
    let existing = [];
    if (existsSync(homePath)) {
      try {
        existing = JSON.parse(readFileSync(homePath, 'utf8'));
      } catch {
        existing = [];
      }
    }
    const live = { ...example[0], projectId };
    const filtered = existing.filter((d) => d.id !== 'ref-booking-local');
    filtered.push(live);
    writeFileSync(homePath, `${JSON.stringify(filtered, null, 2)}\n`);
    console.log(`[bind] merged live config into ${homePath} (password still via secret ref)`);
  }
}

async function checkAutReachable() {
  try {
    const health = await fetch(`${UI_BASE.replace(/\/$/, '')}/api/health`);
    const login = await fetch(`${UI_BASE.replace(/\/$/, '')}/login.html`);
    return { health: health.status, login: login.status, ok: health.ok && login.ok };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
}

async function main() {
  console.log('[bind] Phase 2 — Reference Booking AUT → Rynora (config only)');
  console.log(`[bind] Rynora API ${RYNORA_API}`);
  console.log(`[bind] AUT root  ${AUT_ROOT}`);

  const aut = await checkAutReachable();
  console.log(`[bind] AUT reachability`, aut);

  const auth = await ensureAuth();
  console.log(`[bind] authenticated as ${auth.email}${auth.created ? ' (registered)' : ''}`);

  const project = await ensureProject(auth.token);
  const workspace = await ensureWorkspace(auth.token, project.id);
  await saveEnvironments(auth.token, project.id);

  const overview = await reanalyzeKnowledge(auth.token, project.id);
  console.log('[bind] Knowledge overview counts', overview.counts);
  console.log('[bind] compiledAt', overview.compiledAt);
  console.log('[bind] repositoryUrl', overview.application?.repositoryUrl ?? null);
  console.log(
    '[bind] structure domains',
    overview.structurePreview?.domainCount ?? 0,
    'preview',
    overview.structurePreview?.domains?.length ?? 0,
  );

  let proof = null;
  let overviewForState = overview;
  if (authorProof) {
    proof = await authorProofChain(auth.token, project.id, overview);
    const refreshed = await api(`/api/projects/${project.id}/knowledge/overview`, { token: auth.token });
    if (refreshed.status === 200) {
      overviewForState = refreshed.data;
      console.log(
        '[bind] after authoring structure domains',
        overviewForState.structurePreview?.domainCount,
        'scenarioCount on Login',
        overviewForState.structurePreview?.domains?.[0]?.modules?.[0]?.flows?.[0]?.scenarioCount,
      );
    }
  } else {
    console.log('[bind] skipped authored proof chain (pass --author-proof to create ONE Domain→Scenario)');
  }

  const smokeFlow = await ensureSmokeFlow(auth.token, project.id);
  writeDatasourceExample(project.id);

  const state = {
    boundAt: new Date().toISOString(),
    projectId: project.id,
    projectName: PROJECT_NAME,
    workspaceId: workspace.id,
    workspaceRootPath: workspace.rootPath || AUT_ROOT,
    uiBaseUrl: UI_BASE,
    apiBaseUrl: API_BASE,
    editorEnvironmentId: 'local-ref',
    qdEnvironment: QD_ENV,
    commitSha: gitSha(),
    knowledge: {
      compiledAt: overviewForState.compiledAt,
      counts: overviewForState.counts,
      repositoryUrl: overviewForState.application?.repositoryUrl ?? null,
      structureDomainCount: overviewForState.structurePreview?.domainCount ?? 0,
      note: 'project_source_repos cannot hold a local path; Overview repositoryUrl stays null until a remote VCS bind exists. Local path is project_workspaces.root_path.',
    },
    authoredProof: proof,
    smokeFlowId: smokeFlow?.id || null,
    gaps: [
      'Local AUT path uses project_workspaces, not project_source_repos',
      'Repo Knowledge extract requires Execution Agent scan (not run in this slice)',
      'SutDatasource is runner-config only (no admin UI); password via secret ref',
      'Knowledge does not auto-create Domain/Module/Business Flow from AUT source',
    ],
  };

  writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
  console.log(`[bind] wrote ${STATE_PATH}`);
  console.log('[bind] DONE — open Knowledge at', `#/knowledge/${project.id}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
