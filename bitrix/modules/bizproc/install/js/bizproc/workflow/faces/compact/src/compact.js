import 'ui.design-tokens';

import { mountCompactFaces, subscribeCompactFacesMount } from './compact-faces-mount';
import { CompactFacesView, type CompactFacesData } from './compact-faces-view';

export type { CompactFacesData };
export { CompactFacesView, mountCompactFaces };

subscribeCompactFacesMount();
