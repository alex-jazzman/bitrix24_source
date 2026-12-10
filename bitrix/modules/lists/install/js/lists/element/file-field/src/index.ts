import { Event } from 'main.core';

import {
	getFileFieldGroup,
	mountFileFields,
	type FileFieldGroup,
	type FileFieldSnapshot,
	type FileFieldSubscriber,
} from './feature/mount-file-fields/mount-file-fields';

// the server loads the extension with the containers it draws (CFG-01), and nothing else mounts them
Event.ready((): void => {
	mountFileFields(document);
});

export { getFileFieldGroup, mountFileFields };
export type { FileFieldGroup, FileFieldSnapshot, FileFieldSubscriber };
