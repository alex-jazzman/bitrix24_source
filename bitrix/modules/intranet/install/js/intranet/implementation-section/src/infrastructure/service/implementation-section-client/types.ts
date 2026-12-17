import { type PageModel } from '../../../model/implementation-section/types';

export type PageDto = Omit<PageModel, 'permissions' | 'currentUser'>;
