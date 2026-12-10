import { computed } from 'ui.vue3';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { useLoc } from '../../../../shared/composables';
import './catalog-group-back-btn.css';
import '../catalog-focus-ring.css';

type CatalogGroupBackBtnSetup = {
	iconSet: { [string]: string },
	ariaLabel: string,
};

const GROUP_BACK_BTN_CLASS_NAMES = {
	base: 'editor-chart-group-back-btn',
	collapsed: '--collapsed',
};

const ICON_CLASS_NAMES = {
	base: 'editor-chart-group-back-btn__icon',
	collapsed: '--collapsed',
};

// @vue/component
export const CatalogGroupBackBtn = {
	name: 'CatalogGroupBackBtn',
	components: {
		BIcon,
	},
	props: {
		groupTitle: {
			type: String,
			default: '',
		},
		collapsed: {
			type: Boolean,
			default: false,
		},
	},
	setup(props): CatalogGroupBackBtnSetup
	{
		const { getMessage } = useLoc();
		const ariaLabel = computed((): string => {
			return getMessage('BIZPROCDESIGNER_EDITOR_CATALOG_BACK_TO_GROUPS_ARIA', {
				'#TITLE#': props.groupTitle,
			});
		});

		return {
			iconSet: Outline,
			ariaLabel,
		};
	},
	computed: {
		groupBackBtnCalssNames(): { [string]: boolean }
		{
			return {
				[GROUP_BACK_BTN_CLASS_NAMES.base]: true,
				[GROUP_BACK_BTN_CLASS_NAMES.collapsed]: this.collapsed,
			};
		},
		iconClassNames(): { [string]: boolean }
		{
			return {
				[ICON_CLASS_NAMES.base]: true,
				[ICON_CLASS_NAMES.collapsed]: this.collapsed,
			};
		},
	},
	template: `
		<button
			type="button"
			:class="groupBackBtnCalssNames"
			:aria-label="ariaLabel"
			:data-test-id="$testId('catalogGroupBackBtn')"
		>
			<div
				v-if="!collapsed"
				class="editor-chart-group-back-btn__back-wrapper"
			>
				<BIcon
					:name="iconSet.ARROW_LEFT_XS"
					:size="30"
					class="editor-chart-group-back-btn__back"
				/>
			</div>

			<div :class="iconClassNames">
				<slot name="icon"/>
			</div>

			<p class="editor-chart-group-back-btn__title">
				{{ groupTitle }}
			</p>
		</button>
	`,
};
