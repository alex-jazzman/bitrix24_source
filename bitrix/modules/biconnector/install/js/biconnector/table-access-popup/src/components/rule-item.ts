import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { BLine } from 'ui.system.skeleton.vue';
import { vBTooltip } from 'ui.system.tooltip.vue';
import 'ui.a11y';
import type { BitrixVueComponentProps } from 'ui.vue3';

/**
 * A rule of the rows chosen for the cell: the sign of a filter, its text in one line with the code of the field at
 * its end, a sign telling what the rule is for in a tooltip and a cross that takes it off. The text of a rule comes
 * from the server, so until it is there the row is a skeleton.
 */
export const RuleItem: BitrixVueComponentProps = {
	name: 'BIConnectorTableAccessRuleItem',
	components: {
		BIcon,
		BLine,
	},
	directives: {
		bTooltip: vBTooltip,
	},
	props: {
		text: {
			type: String,
			default: '',
		},
		fieldCode: {
			type: String,
			default: '',
		},
		description: {
			type: String,
			default: '',
		},
		isLoading: {
			type: Boolean,
			default: false,
		},
		isMissing: {
			type: Boolean,
			default: false,
		},
		// The text could not be loaded: the rule stays in the cell all the same.
		isFailed: {
			type: Boolean,
			default: false,
		},
		isReadOnly: {
			type: Boolean,
			default: false,
		},
		// The text opens the window of the rule: the person may set up the rules, and the rule is there.
		isEditable: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['remove', 'edit'],
	data(): { isTextCut: boolean }
	{
		return {
			isTextCut: false,
		};
	},
	compilerOptions: {
		// <visually-hidden> comes from ui.a11y as a custom element, so it is not looked up among components.
		isCustomElement: (tag: string): boolean => tag === 'visually-hidden',
	},
	computed: {
		iconSet(): typeof Outline
		{
			return Outline;
		},
		label(): string
		{
			if (this.isMissing)
			{
				return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_MISSING');
			}

			return this.isFailed ? this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_FAILED') : this.text;
		},
		// The whole text is in a tooltip only when its line cuts it.
		textTooltip(): string
		{
			return this.isTextCut ? this.label : '';
		},
		editLabel(): string
		{
			return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_EDIT_ARIA', { '#TEXT#': this.label });
		},
		removeLabel(): string
		{
			if (this.isLoading)
			{
				return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_REMOVE_LOADING_ARIA');
			}

			return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_REMOVE_ARIA', { '#TEXT#': this.label });
		},
	},
	watch: {
		isMissing(): void
		{
			this.$nextTick(() => this.observeCuts());
		},
		isLoading(): void
		{
			this.$nextTick(() => this.observeCuts());
		},
		isEditable(): void
		{
			this.$nextTick(() => this.observeCuts());
		},
	},
	mounted(): void
	{
		this.observeCuts();
	},
	beforeUnmount(): void
	{
		this.cutObserver?.disconnect();
	},
	methods: {
		// The width of the line changes with the window and the scrollbar of the list, so the cut is watched.
		observeCuts(): void
		{
			this.cutObserver?.disconnect();
			const text: HTMLElement | undefined = this.$refs.text;
			const check = (): void => {
				this.isTextCut = Boolean(text && text.scrollWidth > text.clientWidth);
			};

			check();
			this.cutObserver = new ResizeObserver(check);
			if (text)
			{
				this.cutObserver.observe(text);
			}
		},
	},
	// language=Vue
	template: `
		<li
			class="biconnector-table-access-rule"
			:class="{ '--missing': isMissing || isFailed }"
			:aria-busy="isLoading ? 'true' : null"
			data-testid="biconnector-table-access-rule"
		>
			<span class="biconnector-table-access-rule__icon" aria-hidden="true">
				<BIcon :name="iconSet.FILTER" :size="18"/>
			</span>
			<div v-if="isLoading" class="biconnector-table-access-rule__content">
				<visually-hidden>
					{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_LOADING_ARIA') }}
				</visually-hidden>
				<BLine :height="14" :radius="4"/>
				<BLine :width="120" :height="10" :radius="4"/>
			</div>
			<div v-else class="biconnector-table-access-rule__content">
				<div class="biconnector-table-access-rule__title">
					<button
						v-if="isEditable"
						ref="text"
						v-b-tooltip="{ content: textTooltip, maxWidth: 320 }"
						type="button"
						class="biconnector-table-access-rule__text --editable"
						:aria-label="editLabel"
						data-testid="biconnector-table-access-rule-edit"
						@click="$emit('edit')"
					>{{ label }}</button>
					<span
						v-else
						ref="text"
						v-b-tooltip="{ content: textTooltip, maxWidth: 320 }"
						class="biconnector-table-access-rule__text"
					>{{ label }}</span>
					<span
						v-if="fieldCode && !isMissing"
						class="biconnector-table-access-rule__field"
						data-testid="biconnector-table-access-rule-field"
					>{{ fieldCode }}</span>
					<!-- a rule without a description keeps the place of the sign: the codes stay in one column -->
					<span class="biconnector-table-access-rule__description-slot">
						<span
							v-if="description && !isMissing"
							v-b-tooltip="{ content: description, maxWidth: 320 }"
							class="biconnector-table-access-rule__description"
							role="img"
							tabindex="0"
							:aria-label="description"
							data-testid="biconnector-table-access-rule-description"
						>
							<BIcon :name="iconSet.INFO_CIRCLE" :size="18" aria-hidden="true"/>
						</span>
					</span>
				</div>
			</div>
			<button
				v-if="!isReadOnly"
				type="button"
				class="biconnector-table-access-rule__remove"
				:aria-label="removeLabel"
				data-testid="biconnector-table-access-rule-remove"
				@click="$emit('remove')"
			>
				<BIcon
					:name="iconSet.CROSS_L"
					:size="20"
					color="var(--ui-color-base-4)"
					aria-hidden="true"
				/>
			</button>
		</li>
	`,
};
