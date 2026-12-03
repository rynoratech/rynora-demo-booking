#!/usr/bin/env node
/**
 * Phase 2 certify — verifies bind-state against live Rynora + AUT.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STATE_PATH = join(__dirname, 'bind-state.local.json');
const RYNORA_API = (process.env.RYNORA_API_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');

function fail(msg) {
  console.error(`[certify] FAIL ${msg}`);
  process.exit(1);
}

async function api(path, token) {
  const res = await fetch(`${RYNORA_API}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function main() {
  if (!existsSync(STATE_PATH)) fail(`missing ${STATE_PATH} — run bind-to-rynora.mjs first`);
  const state = JSON.parse(readFileSync(STATE_PATH, 'utf8'));

  const email = process.env.RYNORA_EMAIL;
  const password = process.env.RYNORA_PASSWORD;
  if (!email || !password) {
    // Fall back: re-login not available without credentials; check AUT + state shape only.
    console.warn('[certify] RYNORA_EMAIL/PASSWORD not set — limited checks');
  }

  const autHealth = await fetch(`${state.uiBaseUrl}/api/health`);
  if (!autHealth.ok) fail(`AUT health ${autHealth.status}`);
  const loginPage = await fetch(`${state.uiBaseUrl}/login.html`);
  if (!loginPage.ok) fail(`AUT login page ${loginPage.status}`);
  const html = await loginPage.text();
  if (!html.includes('data-testid="login-form"')) fail('stable login selector missing');

  if (email && password) {
    const login = await fetch(`${RYNORA_API}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const auth = await login.json();
    if (!login.ok || !auth.token) fail(`rynora login ${login.status}`);

    const overview = await api(`/api/projects/${state.projectId}/knowledge/overview`, auth.token);
    if (overview.status !== 200) fail(`knowledge overview ${overview.status}`);
    if (overview.data.application.name !== state.projectName) {
      fail(`project name mismatch ${overview.data.application.name}`);
    }

    const workspaces = await api(
      `/api/projects/${state.projectId}/source-repos/workspaces/list`,
      auth.token,
    );
    if (workspaces.status !== 200) fail(`workspaces ${workspaces.status}`);
    const ws = (workspaces.data.workspaces || []).find((w) => w.id === state.workspaceId);
    if (!ws) fail('workspace missing');

    console.log('[certify] Knowledge counts', overview.data.counts);
    console.log('[certify] Structure domains', overview.data.structurePreview?.domainCount);
    console.log('[certify] repositoryUrl', overview.data.application.repositoryUrl);

    const loginFlow = overview.data.structurePreview?.domains?.[0]?.modules?.[0]?.flows?.[0];
    if (!loginFlow) fail('Application Structure missing authored Login flow');
    if ((loginFlow.scenarioCount || 0) < 1) fail('Business Flow → Scenario link missing (scenarioCount=0)');

    const scenarios = await api(`/api/projects/${state.projectId}/scenarios?limit=20`, auth.token);
    if (scenarios.status !== 200) fail(`scenarios list ${scenarios.status}`);
    const list = scenarios.data.scenarios || [];
    const linked = list.find((s) => s.businessFlowId === loginFlow.id);
    if (!linked) fail('no scenario with businessFlowId matching Login flow');

    const envs = await api(`/api/flows/environments/${state.projectId}`, auth.token);
    if (envs.status !== 200) fail(`environments ${envs.status}`);
    const envList = envs.data.environments || [];
    const localRef = envList.find((e) => e.id === 'local-ref');
    if (!localRef) fail('editor env local-ref missing');
    const vars = Object.fromEntries((localRef.variables || []).map((v) => [v.key, v.value]));
    if (vars.base_url !== state.uiBaseUrl) fail(`base_url mismatch ${vars.base_url}`);
    if (vars.api_url !== state.apiBaseUrl) fail(`api_url mismatch ${vars.api_url}`);
    console.log('[certify] editor env local-ref ok', { base_url: vars.base_url, api_url: vars.api_url });

    if (state.smokeFlowId) {
      const flow = await api(`/api/flows/${state.smokeFlowId}`, auth.token);
      if (flow.status !== 200) fail(`smoke flow ${flow.status}`);
      const base = flow.data.canvasJson?.settings?.baseUrl;
      if (base !== state.uiBaseUrl) fail(`smoke flow baseUrl ${base}`);
      console.log('[certify] smoke flow baseUrl ok (not executed)');
    }

    console.log('[certify] scenario link', { flowId: loginFlow.id, scenarioId: linked.id, title: linked.title });
  }

  console.log('[certify] PASS');
  console.log(JSON.stringify({ projectId: state.projectId, qdEnvironment: state.qdEnvironment, commitSha: state.commitSha }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
