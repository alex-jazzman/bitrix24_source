import { Loc } from 'main.core';
import 'ui.notification';
import { HeadlineMd } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { NoteDocumentPageComponent } from 'note.editor';
import { isInsideMobileApp, NoteMobileBridgeContext, NoteShellHeader } from 'note.ui.mobile-bridge';
import { notifyWithAction } from 'note.ui.notify';

import { ROUTE_NAME_HOME } from '../router/route-names';
import { showDocumentUnavailableNotification } from '../app/document-unavailable-notification.ts';
import { PrintScope } from '../app/print-scope.ts';
import { resolveGoneOnBack, resolveReadingBack } from '../app/reading-back';
import { DocumentAccessDenied } from './document-access-denied.ts';

export const DocumentPage = {
	name: 'DocumentPage',
	components: {
		DocumentAccessDenied,
		HeadlineMd,
		NoteDocumentPageComponent,
		UiButton,
	},
	inject: {
		noteRouteDocumentContext: {
			default: null,
		},
		noteDocumentActions: {
			default: null,
		},
		noteSidebarState: {
			default: null,
		},
	},
	// Inside the app the step back belongs to the shell; only the browser row draws its own.
	provide(): Object
	{
		this.readingBack = (isInsideMobileApp() || NoteMobileBridgeContext.get()) ? null : () => this.goReadingBack();

		return {
			noteReadingBack: this.readingBack,
		};
	},
	props: {
		documentId: {
			type: Number,
			required: true,
		},
	},
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize };
	},
	computed: {
		routeDocumentContext(): Object
		{
			return this.noteRouteDocumentContext ?? {
				status: 'idle',
				docId: 0,
				document: null,
				ancestors: [],
				errorMessage: '',
			};
		},
		children(): Array
		{
			return this.routeDocumentContext?.children ?? [];
		},
		childrenLoading(): boolean
		{
			return Boolean(this.routeDocumentContext?.childrenLoading);
		},
		childrenHasMore(): boolean
		{
			return Boolean(this.routeDocumentContext?.childrenHasMore);
		},
		loadMoreChildren(): Function
		{
			return this.routeDocumentContext?.loadMoreChildren ?? (() => {});
		},
		loadChildren(): Function
		{
			return this.routeDocumentContext?.loadChildren ?? (() => {});
		},
		documentActions(): Object
		{
			return this.noteDocumentActions ?? {};
		},
		// A refusal by rights stays on the article address: the reader has somewhere to come back to
		// once access is granted, and the screen below replaces the article until then.
		accessDenied(): boolean
		{
			return this.routeDocumentContext?.status === 'access_denied';
		},
		isMobile(): boolean
		{
			return this.noteSidebarState?.isMobile === true;
		},
		// On a phone a failed opening keeps the reader on the article with a way to try again: leaving
		// for home would lose the place in the tree the reader came from.
		loadFailed(): boolean
		{
			return this.isMobile && this.routeDocumentContext?.status === 'error';
		},
		// The screens drawn in place of the article on a phone hold the header the article would set:
		// the step back and an empty title, without the buttons of an article that is not there.
		holdsHeader(): boolean
		{
			return this.loadFailed || (this.isMobile && this.accessDenied);
		},
		loadFailedText(): string
		{
			return Loc.getMessage('NOTE_APP_DOCUMENT_LOAD_FAILED') ?? '';
		},
		retryText(): string
		{
			return Loc.getMessage('NOTE_UI_NOTIFY_ACTION_RETRY') ?? '';
		},
	},
	watch: {
		'routeDocumentContext.status': {
			immediate: true,
			handler(status: string): void
			{
				if (status === 'ready')
				{
					this.checkArrival();
				}
				else if (status === 'error' && this.isMobile)
				{
					this.onLoadFailed();
				}
				else if (status === 'not_found' || status === 'error')
				{
					this.onUnavailable();
				}
			},
		},
		'routeDocumentContext.document': {
			immediate: true,
			handler(): void
			{
				this.checkArrival();
			},
		},
		// Taken off before the render: the article mounted in its place sets the header of its own.
		holdsHeader(held: boolean): void
		{
			if (!held)
			{
				this.releaseHeldHeader();
			}
		},
		// Its retry would reload whatever article is open by then, not the one that failed.
		loadFailed(failed: boolean): void
		{
			if (!failed)
			{
				this.closeLoadFailedNotice();
			}
		},
		documentId(): void
		{
			this.closeLoadFailedNotice();
		},
	},
	created(): void
	{
		// Not reactive on purpose: only checkArrival() reads it.
		this.arrivalCheckedId = 0;
		// After the render: the article leaving for the screen clears the header on its way out.
		this.$watch('holdsHeader', (held: boolean) => {
			if (held)
			{
				this.holdHeader();
			}
		}, { immediate: true, flush: 'post' });
	},
	// Marks the print path for as long as the article route lives: a move to another article reuses
	// this page, so the marks stay, and only leaving the article drops them.
	mounted(): void
	{
		this.printScope = new PrintScope(this.$el.closest('.note-editor-app'));
		this.printScope.activate();
	},
	beforeUnmount(): void
	{
		this.printScope?.deactivate();
		this.printScope = null;
		this.releaseHeldHeader();
		this.closeLoadFailedNotice();
	},
	methods: {
		goReadingBack(): void
		{
			const back = resolveReadingBack({ route: this.$route, historyState: window.history.state });
			if (back.kind === 'back')
			{
				this.$router.back();
			}
			else if (back.kind === 'push')
			{
				this.$router.push(back.to);
			}
		},
		onLoadFailed(): void
		{
			this.loadFailedNotice?.close();
			this.loadFailedNotice = notifyWithAction({
				content: this.loadFailedText,
				action: 'retry',
				onAction: () => this.retryLoad(),
				error: true,
			});
		},
		retryLoad(): void
		{
			this.loadFailedNotice?.close();
			this.loadFailedNotice = null;
			void this.routeDocumentContext?.reloadRouteDocumentContext?.();
		},
		closeLoadFailedNotice(): void
		{
			this.loadFailedNotice?.close();
			this.loadFailedNotice = null;
		},
		holdHeader(): void
		{
			this.headerHeld = true;
			NoteShellHeader.set('document', { title: '', buttons: [], back: this.readingBack ?? undefined });
		},
		releaseHeldHeader(): void
		{
			if (this.headerHeld)
			{
				this.headerHeld = false;
				NoteShellHeader.clear('document');
			}
		},
		// A step back to an article archived or deleted since the reader left it goes on to the tree. Checked on
		// coming to an article only: one archived while it is open stays with its notice.
		checkArrival(): void
		{
			const context = this.routeDocumentContext;
			const id = Number(context?.document?.id) || 0;
			if (id <= 0 || id === this.arrivalCheckedId || !this.isMobile || context?.status !== 'ready')
			{
				return;
			}

			this.arrivalCheckedId = id;
			this.leaveGoneOnBack();
		},
		leaveGoneOnBack(): void
		{
			const to = resolveGoneOnBack({
				document: this.routeDocumentContext?.document ?? null,
				historyState: window.history.state,
				resolveLocation: (path) => this.$router?.resolve?.(path) ?? null,
			});
			if (to)
			{
				this.$router.replace(to);
			}
		},
		onUnavailable(): void
		{
			showDocumentUnavailableNotification();
			this.$router.replace({ name: ROUTE_NAME_HOME });
		},
	},
	template: `
		<DocumentAccessDenied v-if="accessDenied" />
		<div
			v-else-if="loadFailed"
			class="note-app-access-denied"
			data-testid="note-doc-load-failed"
		>
			<div class="note-app-access-denied__text">
				<HeadlineMd>{{ loadFailedText }}</HeadlineMd>
			</div>
			<div class="note-app-access-denied__action">
				<UiButton
					:text="retryText"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					@click="retryLoad"
				/>
			</div>
		</div>
		<NoteDocumentPageComponent
			v-else
			:document-id="documentId"
			:route-document-context="routeDocumentContext"
			:children="children"
			:children-loading="childrenLoading"
			:children-has-more="childrenHasMore"
			:load-children="loadChildren"
			:load-more-children="loadMoreChildren"
			:document-actions="documentActions"
		/>
	`,
};
