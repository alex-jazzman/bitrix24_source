import 'main.date';
import 'ui.system.dialog';
import 'ui.icon-set';

import 'note.analytics';
import 'note.ui.theme-context';

export { SearchWindowService } from './services/search-window-service';
export { createSearch } from './feature/search/search';
// The former name of the search, with its state and its actions, kept for the consumers of the extension.
export { createSearch as createSearchWindowModel } from './feature/search/search';
export { groupRecent } from './model/recent-groups';
export { SearchWindow } from './search-window';

export { NoteSearchScreen } from './phone/search-screen';
export { searchScreenStore } from './phone/search-screen-store';
