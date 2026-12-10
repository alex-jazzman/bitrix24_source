import { markRaw } from 'ui.vue3';
import { Loc, Type } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { NoteShellFeatures, NoteShellHeader } from 'note.ui.mobile-bridge';

import { toWebIcon } from './shell-header-icons';

type ShellHeaderRowSources = {
	header: typeof NoteShellHeader,
	features: typeof NoteShellFeatures,
};

const ROW_TEMPLATE = `
	<div
		v-if="visible"
		class="note-shell-header-row"
		data-testid="note-shell-header-row"
	>
		<button
			v-if="header.back"
			type="button"
			class="note-shell-header-row__control"
			data-testid="note-shell-header-back"
			:aria-label="backLabel"
			@click="pressBack"
		>
			<BIcon :name="backIcon" :size="24" />
		</button>
		<span class="note-shell-header-row__title">{{ header.title }}</span>
		<div class="note-shell-header-row__buttons">
			<button
				v-for="button in buttons"
				:key="button.id"
				type="button"
				class="note-shell-header-row__control"
				:class="{ '--text': !button.webIcon, '--accent': button.accent, '--group-end': button.id === 'redo' }"
				:data-testid="'note-shell-header-button-' + button.id"
				:aria-label="button.label"
				:aria-pressed="button.pressed"
				:aria-disabled="button.disabled ? 'true' : null"
				:disabled="button.disabled"
				@click="press(button.id, $event)"
			>
				<BIcon v-if="button.webIcon" :name="button.webIcon" :size="24" />
				<template v-else>{{ button.label }}</template>
			</button>
		</div>
	</div>
`;

/**
 * The header of the page drawn by the page itself: in the browser and in a shell that did not confirm
 * its native header. The sources are passed in so that the row can be tried without the bridge.
 */
export function createShellHeaderRow(sources: ShellHeaderRowSources): Object
{
	return {
		name: 'ShellHeaderRow',
		components: { BIcon },
		data()
		{
			return {
				header: markRaw(sources.header.get()),
				visible: sources.header.isRowVisible(),
			};
		},
		computed: {
			backIcon(): string
			{
				return Outline.CHEVRON_LEFT_L;
			},
			backLabel(): string
			{
				return String(Loc.getMessage('NOTE_APP_SHELL_HEADER_ARIA_BACK') ?? '');
			},
			buttons(): Array<Object>
			{
				return this.header.buttons.map((button: Object) => {
					const webIcon = toWebIcon(button.icon);

					return {
						id: button.id,
						label: String(button.label ?? ''),
						webIcon,
						// A word ("Done") is an action, not a toggle: when active it only takes the accent color.
						pressed: webIcon && Type.isBoolean(button.active) ? String(button.active) : null,
						accent: !webIcon && button.active === true,
						disabled: button.disabled === true,
					};
				});
			},
		},
		created()
		{
			this.unsubscribers = [
				sources.header.subscribe(() => this.refresh()),
				sources.features.subscribe(() => this.refresh()),
			];
		},
		beforeUnmount()
		{
			this.unsubscribers.forEach((unsubscribe: Function) => unsubscribe());
			this.unsubscribers = [];
		},
		methods: {
			refresh(): void
			{
				this.header = markRaw(sources.header.get());
				this.visible = sources.header.isRowVisible();
			},
			pressBack(): void
			{
				this.header.back?.();
			},
			press(id: string, event: MouseEvent): void
			{
				const button = this.header.buttons.find((item: Object) => item.id === id);
				if (!button || button.disabled === true || !Type.isFunction(button.onPress))
				{
					return;
				}

				button.onPress({ target: event.currentTarget });
			},
		},
		template: ROW_TEMPLATE,
	};
}

export const ShellHeaderRow = createShellHeaderRow({
	header: NoteShellHeader,
	features: NoteShellFeatures,
});
