/**
 * Validate and assemble a report snapshot from the original assessment and optional computed sections.
 * Section identity, timestamps and expiry prevent missing or stale results being presented as current evidence.
 */
/** Bounded, volatile report sections bound to an unchanged genuine assessment. */
import {validateAssessmentResponse} from './api-client.js';
import {validateEvidenceResponse} from './evidence-api.js';
import {validateAlternativesResponse} from './alternatives-api.js';
import {compareAssessments} from './stability-model.js';
import {MODEL_FEATURES} from './loan-contract.js';

export const SECTION_KINDS = Object.freeze(['evidence', 'stability', 'alternatives']);
const TTL = 15 * 60 * 1000;
const finite = value => typeof value === 'number' && Number.isFinite(value);
// Bind optional sections to the entire original record, including response identity and calculation time.
export function assessmentKey(assessment) {
  if (!assessment?.request || !assessment?.response) return null;
  return JSON.stringify([assessment.request, assessment.response, assessment.createdAt, Boolean(assessment.isDemo)]);
}
// A section must satisfy its own contract and remain within the bounded volatile report size.
export function validateSection(kind, data, assessment) {
  if (!SECTION_KINDS.includes(kind) || !assessmentKey(assessment) || new TextEncoder().encode(JSON.stringify(data)).length > 64 * 1024) throw new Error('Invalid report section.');
  validateAssessmentResponse(assessment.response);
  const context = {expectedAssessmentId: assessment.response.assessment_id,
    expectedModelVersion: assessment.response.risk.model_version, expectedPolicyVersion: assessment.response.eligibility.policy_version};
  if (kind === 'evidence') validateEvidenceResponse(data, context);
  if (kind === 'alternatives') validateAlternativesResponse(data, {assessment});
  if (kind === 'stability') {
    if (!['fixed-debt', 'explicit-dti'].includes(data?.debtMode)) throw new Error('Invalid scenario debt assumption.');
    const scenario = {request: data.scenario, response: data.response};
    const allowed = new Set(['loan_amnt', 'annual_inc', 'dti']);
    for (const field of MODEL_FEATURES) {
      if (!allowed.has(field) && (assessment.request[field] ?? null) !== (scenario.request?.[field] ?? null)) throw new Error('Unexpected hypothetical feature change.');
    }
    const calculated = compareAssessments(assessment, scenario, {debtMode: data.debtMode});
    if (JSON.stringify(calculated) !== JSON.stringify(data.comparison)) throw new Error('Inconsistent sensitivity observations.');
  }
  return data;
}
// Assemble only current recorded results; missing, stale and unverifiable sections retain honest statuses.
// In plain English: Validate original context and eligible current sections before a report can be rendered.
export function buildReportSnapshot(state, {now = Date.now(), backend = {status: 'UNAVAILABLE', message: 'Backend status has not been verified.'}} = {}) {
  const assessment = state?.assessment;
  if (!assessment || state.pending || !finite(assessment.createdAt) || assessment.createdAt > now
      || !finite(state.updatedAt) || now - state.updatedAt >= TTL
      || (assessment.isDemo && now - assessment.createdAt >= TTL)) return null;
  validateAssessmentResponse(assessment.response);
  const sections = {};
  for (const kind of SECTION_KINDS) {
    const record = state.sections?.[kind];
    let status = 'MISSING', data = null, createdAt = null;
    let reason = 'This section has not been computed in the current volatile workspace. Visit its page to request genuine results. Browser recovery may retain only the original fictional demo.';
    if (record) {
      createdAt = finite(record.createdAt) ? record.createdAt : null;
      if (record.sourceKey !== assessmentKey(assessment) || createdAt === null || createdAt > now || now - createdAt >= TTL) {
        status = 'STALE'; reason = 'The saved section is expired or belongs to a different original assessment. Compute it again.';
      } else {
        try { validateSection(kind, record.data, assessment); status = 'AVAILABLE'; data = structuredClone(record.data); reason = 'Genuine prior result bound to this original assessment; see its calculation time.'; }
        catch { status = 'UNAVAILABLE'; reason = 'The saved section could not be verified. Recompute it before using these observations.'; }
      }
    }
    sections[kind] = {status, data, createdAt, reason};
  }
  return {assessment: structuredClone(assessment), generatedAt: now, backend, sections};
}
// Validate the full report again at the rendering boundary, even when it came from worker memory.
export function validateReportSnapshot(value) {
  if (!value || !finite(value.generatedAt) || !['CURRENT', 'UNAVAILABLE'].includes(value.backend?.status)
      || typeof value.backend.message !== 'string') throw new Error('Invalid report context.');
  validateAssessmentResponse(value.assessment?.response);
  if (!value.assessment?.request || !finite(value.assessment.createdAt)) throw new Error('Invalid original assessment.');
  for (const kind of SECTION_KINDS) {
    const section = value.sections?.[kind];
    if (!section || !['AVAILABLE', 'MISSING', 'STALE', 'UNAVAILABLE'].includes(section.status) || typeof section.reason !== 'string') throw new Error('Invalid report section status.');
    if (section.status === 'AVAILABLE') validateSection(kind, section.data, value.assessment);
    else if (section.data !== null) throw new Error('Unavailable sections must not contain results.');
  }
  return value;
}
