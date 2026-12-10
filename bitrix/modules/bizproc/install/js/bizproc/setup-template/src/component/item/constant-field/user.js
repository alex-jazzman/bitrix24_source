import { Loc, Text, Type } from 'main.core';
import { TagSelector } from 'ui.entity-selector';

const ENTITY_TYPES = Object.freeze({
	USER: 'user',
	DEPARTMENT: 'structure-node',
});

// A department tag chosen without its subdepartments (HR) carries this mark, one with them (HRR) does not.
const FLAT_DEPARTMENT_SUFFIX = ':F';

const VALUE_PARSERS = [
	{
		template: /^group_hrr(\d+)$/,
		format: (match) => [ENTITY_TYPES.DEPARTMENT, match[1]],
	},
	{
		template: /^group_hr(\d+)$/,
		format: (match) => [ENTITY_TYPES.DEPARTMENT, `${match[1]}:F`],
	},
	{
		template: /^user_(\d+)$/,
		format: (match) => [ENTITY_TYPES.USER, match[1]],
	},
];

// @vue/component
export const ConstantUser = {
	name: 'ConstantUser',
	props: {
		item: {
			type: Object,
			required: true,
		},
		modelValue: {
			type: [String, Array],
			default: '',
		},
	},
	emits: ['update:modelValue', 'constantRecipients'],
	mounted(): void
	{
		this.initializeSelector();
	},
	beforeUnmount(): void
	{
		if (this.tagSelector)
		{
			this.tagSelector.getDialog().destroy();
			this.tagSelector = null;
		}
	},
	methods: {
		syncValue(): void
		{
			if (!this.tagSelector)
			{
				return;
			}

			const tags = this.tagSelector.getTags();
			const newValues = tags.map((tag) => {
				const rawId = tag.getId();
				const title = tag.getTitle();
				const entityId = tag.getEntityId();

				if (entityId === ENTITY_TYPES.USER)
				{
					return `${title}[${rawId}]`;
				}

				if (entityId === ENTITY_TYPES.DEPARTMENT)
				{
					if (Type.isString(rawId) && rawId.endsWith(FLAT_DEPARTMENT_SUFFIX))
					{
						const id = rawId.replace(FLAT_DEPARTMENT_SUFFIX, '');

						return `${title}[HR${id}]`;
					}

					return `${title}[HRR${rawId}]`;
				}

				return null;
			}).filter(Boolean);

			if (this.item.multiple)
			{
				this.$emit('update:modelValue', newValues.join(';'));
			}
			else
			{
				this.$emit('update:modelValue', newValues.length > 0 ? newValues[0] : '');
			}

			this.announceRecipients(tags);
		},
		/**
		 * Who the value names, told to the form apart: people by id and name, departments by id, with
		 * whether their subdepartments come along, and title. A department is checked as a whole rather
		 * than unfolded into the people it holds today: its list changes by itself.
		 */
		announceRecipients(tags: Array): void
		{
			const recipients = tags
				.filter((tag) => tag.getEntityId() === ENTITY_TYPES.USER)
				.map((tag) => ({ id: Text.toInteger(tag.getId()), name: tag.getTitle() }))
				.filter((recipient) => recipient.id > 0)
			;

			const departments = tags
				.filter((tag) => tag.getEntityId() === ENTITY_TYPES.DEPARTMENT)
				.map((tag) => {
					const rawId = String(tag.getId());
					const withSubdepartments = !rawId.endsWith(FLAT_DEPARTMENT_SUFFIX);

					return {
						id: Text.toInteger(withSubdepartments ? rawId : rawId.slice(0, -FLAT_DEPARTMENT_SUFFIX.length)),
						withSubdepartments,
						title: tag.getTitle(),
					};
				})
				.filter((department) => department.id > 0)
			;

			this.$emit('constantRecipients', this.item.id, recipients, departments);
		},
		getPreselectedItems(): Array
		{
			const valuesToParse = this.normalizeModelValue();
			if (valuesToParse.length === 0)
			{
				return [];
			}

			const parsedValues = valuesToParse.map((element) => this.parseValue(element));

			return parsedValues.filter(Boolean);
		},
		normalizeModelValue(): Array<string>
		{
			const { modelValue, item } = this;

			if (item.multiple && Type.isStringFilled(modelValue))
			{
				return modelValue.split(';');
			}

			if (Type.isArray(modelValue))
			{
				return modelValue;
			}

			return modelValue ? [String(modelValue)] : [];
		},
		parseValue(rawValue: string): Array | null
		{
			const value = String(rawValue).trim();
			if (!value)
			{
				return null;
			}

			for (const parser of VALUE_PARSERS)
			{
				const match = value.match(parser.template);
				if (match)
				{
					return parser.format(match);
				}
			}

			return [ENTITY_TYPES.USER, value];
		},
		initializeSelector(): void
		{
			this.tagSelector = new TagSelector({
				multiple: this.item.multiple,
				showCreateButton: false,
				dialogOptions: {
					context: `BIZPROC_USER_SELECTOR_${this.item.id}`,
					preselectedItems: this.getPreselectedItems(),
					popupOptions: {
						className: 'bizproc-setup-template__no-tabs-selector-popup',
					},
					width: 500,
					entities: [
						{
							id: ENTITY_TYPES.USER,
							options: { inviteEmployeeLink: false },
						},
						{
							id: ENTITY_TYPES.DEPARTMENT,
							options: {
								selectMode: 'usersAndDepartments',
								allowSelectRootDepartment: true,
								allowFlatDepartments: true,
							},
						},
					],
					multiple: this.item.multiple,
					showAvatars: true,
					dropdownMode: true,
					compactView: true,
					height: 250,
				},
				addButtonCaption: Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_FORM_ADD_USER'),
				events: {
					onAfterTagAdd: this.syncValue,
					onAfterTagRemove: this.syncValue,
				},
			});

			this.tagSelector.renderTo(this.$refs.container);
		},
	},
	template: `
		<div ref="container" data-test-id="bizproc-setup-template__form-user"></div>
	`,
};
