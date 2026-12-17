import {
	type Backend,
	type Channel,
	type From,
	type To,
	replaceCustomMessagePlaceholders,
} from 'messageservice.message.editor';

import { CrmValuesContentProvider } from './content-provider/crm-values-content-provider';
import { Editor, type State, type EditorOptions, type Context } from './editor';
import { EscapeService } from './service/escape-service';

export { Editor, EscapeService, CrmValuesContentProvider, replaceCustomMessagePlaceholders };

export type {
	State,
	EditorOptions,
	Context,
	Backend,
	Channel,
	From,
	To,
};
