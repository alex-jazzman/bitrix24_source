import 'ui.design-tokens';

import { captureReloadRecords } from './feature/reload-release/reload-release';
import './infrastructure/pull/content-updated/content-updated';
import './infrastructure/pull/edit-released/edit-released';
import './style.css';

// STORE-01: the records of the previous page are taken before anything of the page can listen to `pageshow`.
captureReloadRecords();

export { MarkdownPage } from './application/markdown-page';
export type { MarkdownPageOptions } from './application/markdown-page';
export type { DocumentState, PageState } from './model/page-state/types';
