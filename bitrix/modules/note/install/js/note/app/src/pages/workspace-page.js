import { Loc } from 'main.core';
import 'ui.notification';

import { notifyError } from 'note.ui.notify';
import { NoteWorkspacePageComponent } from 'note.workspace';

import { ROUTE_NAME_DOCUMENT, ROUTE_NAME_HOME } from '../router/route-names';
import { PUBLIC_MODE_INJECT_KEY } from '../public/public-mode';

export const WorkspacePage = {
	name: 'WorkspacePage',
	components: {
		NoteWorkspacePageComponent,
	},
	inject: {
		// Home is the way out of an unusable base - and in the public circuit home IS that base: the
		// route redirects to it, because a visitor has no list of bases to go back to. So the way out
		// leads back in, and a base that keeps answering "not found" would bounce between the two
		// forever. The visitor gets the notification and stays where he is.
		isPublicMode: { from: PUBLIC_MODE_INJECT_KEY, default: false },
	},
	props: {
		collectionId: { type: Number, required: true },
	},
	methods: {
		onOpen(payload): void
		{
			const documentId = Number(payload?.documentId);
			if (!Number.isFinite(documentId) || documentId <= 0)
			{
				return;
			}

			this.$router.push({
				name: ROUTE_NAME_DOCUMENT,
				params: { id: documentId },
			});
		},
		onArchived(): void
		{
			if (this.isPublicMode)
			{
				return;
			}

			this.$router.replace({ name: ROUTE_NAME_HOME });
		},
		// The base is gone for good, so the page it had is gone with it.
		onHardDeleted(): void
		{
			this.$router.replace({ name: ROUTE_NAME_HOME });
		},
		onNotFound(): void
		{
			const message = Loc.getMessage('NOTE_WORKSPACE_NOT_FOUND') || '';
			if (message !== '')
			{
				notifyError({
					content: message,
					position: 'top-right',
				});
			}

			if (this.isPublicMode)
			{
				return;
			}

			this.$router.replace({ name: ROUTE_NAME_HOME });
		},
	},
	template: `
		<NoteWorkspacePageComponent
			:collection-id="collectionId"
			@open="onOpen"
			@archived="onArchived"
			@hard-deleted="onHardDeleted"
			@not-found="onNotFound"
		/>
	`,
};
