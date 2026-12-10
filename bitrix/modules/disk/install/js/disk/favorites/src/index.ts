import { FolderListFavorites, provideDefaultDependencies } from './application/folder-list-favorites';
import { createPlatformDependencies } from './application/platform-dependencies';

provideDefaultDependencies(createPlatformDependencies);

export { FolderListFavorites };
export type { FolderListFavoritesOptions } from './application/folder-list-favorites';
