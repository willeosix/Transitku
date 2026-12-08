export type ApiErrorKind =
  | 'offline'
  | 'server'
  | 'unauthorized'
  | 'rate_limited'
  | 'validation'
  | 'not_found'
  | 'too_large'
  | 'unknown';

interface ErrorLike {
  isAxiosError?: boolean;
  code?: string;
  response?: { status?: number; data?: unknown };
}

/**
 * Sorts a failed request into what the user can do about it. No response at all means the phone
 * could not reach the server (no connection, DNS, timeout); the app shows that as offline.
 */
export function classifyApiError(error: unknown): ApiErrorKind {
  const e = error as ErrorLike | null;
  if (!e || typeof e !== 'object' || !e.isAxiosError) return 'unknown';
  const status = e.response?.status;
  if (!status) return 'offline';
  if (status === 401 || status === 403) return 'unauthorized';
  if (status === 429) return 'rate_limited';
  if (status === 404) return 'not_found';
  if (status === 413) return 'too_large';
  if (status === 400 || status === 422) return 'validation';
  if (status >= 500) return 'server';
  return 'unknown';
}

/**
 * Why the server rejected a crowd report, from `data.reason.code` (pocketbase/pb_hooks/report_rules.js).
 * The app shows its own text for each reason, so the message is in the user's language.
 * `other` covers rules the form already checks, unknown codes and servers that send no code.
 */
export type ReportRejectReason =
  | 'gps'
  | 'outside'
  | 'tooFarStop'
  | 'tooFarBus'
  | 'busNoPosition'
  | 'busGone'
  | 'stopGone'
  | 'photoType'
  | 'photoTooLarge'
  | 'other';

const REPORT_REJECT_REASONS: Record<string, ReportRejectReason> = {
  gps_required: 'gps',
  gps_incomplete: 'gps',
  gps_invalid: 'gps',
  outside_area: 'outside',
  too_far_stop: 'tooFarStop',
  too_far_bus: 'tooFarBus',
  vehicle_no_position: 'busNoPosition',
  vehicle_not_found: 'busGone',
  stop_not_found: 'stopGone',
  photo_type: 'photoType',
  photo_invalid: 'photoType',
  photo_too_large: 'photoTooLarge',
};

function responseData(error: unknown): Record<string, unknown> | null {
  const data = (error as ErrorLike | null)?.response?.data;
  return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
}

/** Field errors of a PocketBase 400 answer: `data: { field: { code, message } }`. */
function fieldCodes(error: unknown): Record<string, string> {
  const fields = responseData(error)?.data;
  if (!fields || typeof fields !== 'object') return {};
  const codes: Record<string, string> = {};
  for (const [name, detail] of Object.entries(fields as Record<string, unknown>)) {
    const code = (detail as { code?: unknown } | null)?.code;
    if (typeof code === 'string') codes[name] = code;
  }
  return codes;
}

export function reportRejectReason(error: unknown): ReportRejectReason {
  const code = fieldCodes(error).reason;
  return (code && REPORT_REJECT_REASONS[code]) || 'other';
}

export type SignUpField = 'name' | 'email' | 'password' | 'passwordConfirm';
export type SignUpProblem = 'emailTaken' | 'email' | 'passwordShort' | 'passwordMismatch' | 'required' | 'invalid';

/**
 * Sign-up field errors from the account service (PocketBase), as problems the app words itself.
 * PocketBase sends English messages, so only the codes are used.
 */
export function signUpProblems(error: unknown): Partial<Record<SignUpField, SignUpProblem>> {
  const problems: Partial<Record<SignUpField, SignUpProblem>> = {};
  const fields: SignUpField[] = ['name', 'email', 'password', 'passwordConfirm'];
  for (const [name, code] of Object.entries(fieldCodes(error))) {
    if (!fields.includes(name as SignUpField)) continue;
    const field = name as SignUpField;
    if (code === 'validation_required') problems[field] = 'required';
    else if (code === 'validation_not_unique' && field === 'email') problems[field] = 'emailTaken';
    else if (field === 'email' && code.includes('email')) problems[field] = 'email';
    else if (field === 'password' && /length|min_text|too_short/.test(code)) problems[field] = 'passwordShort';
    else if (field === 'passwordConfirm' && code.includes('mismatch')) problems[field] = 'passwordMismatch';
    else problems[field] = 'invalid';
  }
  return problems;
}
