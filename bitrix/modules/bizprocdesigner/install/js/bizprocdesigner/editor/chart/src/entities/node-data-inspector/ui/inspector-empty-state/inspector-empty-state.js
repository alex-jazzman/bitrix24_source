import { Loc } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';
import { HeadlineMd, TextLg } from 'ui.system.typography.vue';

import { EmptyStateIcon, EMPTY_STATE_ICON_PANEL_SIZE } from '../../../../shared/ui/empty-state-icon/empty-state-icon';

import './style.css';

// @vue/component
export const InspectorEmptyState = {
	name: 'InspectorEmptyState',
	components: {
		EmptyStateIcon,
		HeadlineMd,
		TextLg,
	},
	setup(): Object
	{
		return {
			EMPTY_STATE_ICON_PANEL_SIZE,
			Outline,
		};
	},
	computed: {
		title(): string
		{
			return Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_EMPTY_STATE_TITLE');
		},
		description(): string
		{
			return Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_EMPTY_STATE_DESCRIPTION');
		},
	},
	template: `
		<div
			class="bizprocdesigner-inspector-empty-state"
			:data-test-id="$testId('inspectorEmptyState')"
		>
			<EmptyStateIcon
				:name="Outline.DATABASE"
				:size="EMPTY_STATE_ICON_PANEL_SIZE"
			/>
			<div class="bizprocdesigner-inspector-empty-state__text">
				<HeadlineMd
					align="center"
					:className="'bizprocdesigner-inspector-empty-state__title'"
				>
					{{ title }}
				</HeadlineMd>
				<TextLg
					align="center"
					:className="'bizprocdesigner-inspector-empty-state__description'"
				>
					{{ description }}
				</TextLg>
			</div>
		</div>
	`,
};
