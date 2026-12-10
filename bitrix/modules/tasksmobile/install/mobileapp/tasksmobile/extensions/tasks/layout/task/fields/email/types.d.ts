import { ElementStyle } from '../../../../../../../../../../mobile/dev/janative/types/style/element';
import type { TaskEmail } from '../../../../statemanager/redux/slices/tasks/model/task/types';

export type EmailFieldProps = {
	id: string,
	email?: TaskEmail,
	testId?: string,
	style?: Partial<ElementStyle>,
};
