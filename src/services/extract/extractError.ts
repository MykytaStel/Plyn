export type ExtractErrorCode =
  | 'method_not_allowed'
  | 'invalid_request'
  | 'invalid_url'
  | 'unsupported_protocol'
  | 'blocked_host'
  | 'too_many_redirects'
  | 'timeout'
  | 'response_too_large'
  | 'rate_limited'
  | 'login_required'
  | 'js_required'
  | 'upstream_error'
  | 'no_article'
  | 'network_error';

export class ExtractError extends Error {
  readonly code: ExtractErrorCode | 'unknown';
  readonly status?: number;

  constructor(
    code: ExtractErrorCode | 'unknown',
    details: { status?: number } = {}
  ) {
    super(code);
    this.name = 'ExtractError';
    this.code = code;
    this.status = details.status;
  }
}
