// EXT-01 (NORMATIVE): named exports only, `export *` is forbidden.
//
// Side-effect import, per architecture.md § 7: it makes the EVT-02 pull handler subscribe when the
// extension loads. The facade is the only place allowed to reach `infrastructure` directly (§ 3).
import './infrastructure/pull/run-state/run-state';
import './application/exclusion-grid';

export { DuplicateSearch } from './application/duplicate-search';
export type { DuplicateSearchParams } from './application/duplicate-search';
