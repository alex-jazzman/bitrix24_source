import { Dom, Event as CoreEvent, Loc, Reflection, Tag, Text, Type } from 'main.core';
import { BitrixVue, defineComponent, markRaw } from 'ui.vue3';
import { Button, ButtonSize, AirButtonStyle } from 'ui.buttons';
import { Button as UiButton } from 'ui.vue3.components.button';
import { BInput, InputSize } from 'ui.system.input.vue';
import { BMenu } from 'ui.system.menu.vue';
import { Vue as CheckboxVue } from 'ui.system.checkbox';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Vue as AlertVue, AlertDesign } from 'ui.system.alert';
import { HeadlineLg, HeadlineSm, TextSm, TextMd } from 'ui.system.typography.vue';
import { Dialog, type DialogOptions } from 'ui.system.dialog';
import { Popup } from 'main.popup';
import { SidePanel } from 'main.sidepanel';
import { FocusTrap, FocusZone, FocusKeys } from 'ui.a11y';
import { VueUploaderAdapter } from 'ui.uploader.vue';
import { TileWidgetComponent } from 'ui.uploader.tile-widget';
import { ProgressBar } from 'ui.progressbar';

import { ImportApi, getActionError, type ImportActions } from './api';
import {
	collectSelectedCodes,
	makeSnapshot,
	shouldMarkChanged,
	statisticsFromSale,
	type ImportMode,
	type ImportSnapshot,
	type ImportSource,
	type ImportStatus,
	type SaleStatistics,
} from './import-state';
import './style.css';

type LocationSet = { code: string; name: string; children: LocationSet[] };
type Choice = { value: string; name: string };
type DepthLevel = Choice & { types: string[]; default: boolean };
type Bootstrap = {
	canUseRemote: boolean;
	locationSets: LocationSet[];
	depthLevels: DepthLevel[];
	options: {
		packs: Choice[];
		additional: Choice[];
		canExcludeCountryDistrict: boolean;
		timeLimit: number;
	};
	statistics: SaleStatistics;
	firstImport: boolean;
	csrf: string;
	actions: ImportActions;
};

const message = (key: string): string => Loc.getMessage(`CRM_LOCATION_IMPORT_${key}`) ?? '';
const languageId = (Loc.getMessage('LANGUAGE_ID') || 'en').split('\uFEFF')[0] || 'en';
const locale = languageId === 'kz' ? 'kk-KZ' : languageId;
const countFormatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
const progressFormatter = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
const formatCount = (value: number): string => countFormatter.format(value);
const formatProgress = (value: number): string => progressFormatter.format(value / 100);
const Checkbox = CheckboxVue.Checkbox;
const Alert = AlertVue.Alert;
const stageMessageKeys: Record<string, string> = {
	DOWNLOAD_FILES: 'STAGE_DOWNLOAD_FILES',
	DELETE_ALL: 'STAGE_DELETE_ALL',
	DROP_INDEXES: 'STAGE_DROP_INDEXES',
	PROCESS_FILES: 'STAGE_PROCESS_FILES',
	INTEGRITY_PRESERVE: 'STAGE_INTEGRITY_PRESERVE',
	REBALANCE_WALK_TREE: 'STAGE_REBALANCE_WALK_TREE',
	REBALANCE_CLEANUP_TEMP_TABLE: 'STAGE_REBALANCE_CLEANUP_TEMP_TABLE',
	RESTORE_INDEXES: 'STAGE_RESTORE_INDEXES',
};

const SourceSelector = defineComponent({
	name: 'CrmLocationImportSourceSelector',
	props: { modelValue: { type: String, required: true }, canUseRemote: { type: Boolean, required: true } },
	emits: ['update:modelValue'],
	data()
	{
		return { zone: null as FocusZone | null, buttons: [] as Array<InstanceType<typeof Button>> };
	},
	watch: {
		modelValue(): void
		{
			this.syncButtons();
		},
	},
	mounted()
	{
		const root = this.$refs.group as HTMLElement;
		const choices: Array<{ source: ImportSource; text: string }> = [
			{ source: 'remote', text: message('SOURCE_REMOTE') },
			{ source: 'file', text: message('SOURCE_FILE') },
		];
		this.buttons = choices.map(({ source, text }, index) => {
			const button = new Button({
				text,
				useAirDesign: true,
				size: ButtonSize.SMALL,
				style: AirButtonStyle.OUTLINE,
				removeRightCorners: index === 0,
				removeLeftCorners: index === 1,
				disabled: source === 'remote' && !this.canUseRemote,
				onclick: () => this.$emit('update:modelValue', source),
			});
			button.renderTo(root);

			return markRaw(button);
		});
		this.zone = markRaw(new FocusZone(root, { bindKeys: FocusKeys.ArrowHorizontal | FocusKeys.HomeAndEnd }));
		this.zone.activate();
		this.syncButtons();
	},
	beforeUnmount()
	{
		this.zone?.deactivate();
	},
	methods: {
		syncButtons(): void
		{
			this.buttons.forEach((button, index) => {
				const selected = this.modelValue === (index === 0 ? 'remote' : 'file');
				button.setActive(selected);
				button.setProps({ 'aria-pressed': String(selected) });
			});
		},
	},
	template: '<div ref="group" role="group" class="crm-locations-import__source-options" />',
});

const RegionNode = defineComponent({
	name: 'CrmLocationImportRegionNode',
	components: { BIcon, Checkbox, TextMd },
	props: { item: { type: Object, required: true }, selected: { type: Array, required: true } },
	setup(): Object
	{
		return { Outline };
	},
	computed: {
		checkboxId(): string
		{
			return `import-region-${this.item.code || 'world'}`;
		},
		isChecked(): boolean
		{
			if (this.item.code === '')
			{
				return this.item.children.length > 0
					&& this.item.children.every((child: LocationSet) => this.selected.includes(child.code));
			}

			return this.selected.includes(this.item.code);
		},
	},
	template: `
		<div class="bx-ui-item-tree-node crm-locations-import__tree-node" :data-node-id="item.code">
			<div class="crm-locations-import__tree-row">
				<button v-if="item.children.length" type="button" class="bx-ui-item-tree-expander
					crm-locations-import__tree-expander" :aria-label="item.name"
					:aria-expanded="false">
					<BIcon :name="Outline.CHEVRON_RIGHT_M" :size="20"
						class="crm-locations-import__tree-chevron" aria-hidden="true" />
				</button>
				<span v-else aria-hidden="true"></span>
				<div class="crm-locations-import__tree-label">
					<Checkbox :id="checkboxId" class="bx-ui-item-tree-checkbox" :value="item.code"
						:model-value="isChecked" />
					<label :for="checkboxId"><TextMd>{{ item.name }}</TextMd></label>
				</div>
			</div>
			<div v-if="item.children.length"
				class="bx-ui-item-tree-children crm-locations-import__tree-children">
				<CrmLocationImportRegionNode v-for="child in item.children" :key="child.code"
					:item="child" :selected="selected" />
			</div>
		</div>
	`,
});

const RegionsSelector = defineComponent({
	name: 'CrmLocationImportRegionsSelector',
	components: { RegionNode, TextSm },
	props: {
		modelValue: { type: Array, required: true },
		items: { type: Array, required: true },
		error: { type: String, default: '' },
	},
	emits: ['update:modelValue'],
	mounted()
	{
		const root = this.$refs.tree as HTMLElement;
		const ItemTree = (BX as unknown as { ui: { itemTree: new (options: Record<string, unknown>) => unknown } })
			.ui.itemTree;
		new ItemTree({
			scope: root,
			bindEvents: {
				'toggle-bundle-before': (expanded: boolean, controls: { node: HTMLElement; expander: HTMLElement }) => {
					if (expanded)
					{
						Dom.addClass(controls.node, 'expanded');
					}
					else
					{
						Dom.removeClass(controls.node, 'expanded');
					}
					controls.expander.setAttribute('aria-expanded', String(expanded));
				},
			},
		});
		CoreEvent.bind(root, 'click', this.onClick);
		CoreEvent.bind(root, 'keydown', this.onKeyDown);
	},
	beforeUnmount()
	{
		const root = this.$refs.tree as HTMLElement;
		CoreEvent.unbind(root, 'click', this.onClick);
		CoreEvent.unbind(root, 'keydown', this.onKeyDown);
	},
	methods: {
		onClick(event: MouseEvent): void
		{
			const target = event.target as HTMLElement;
			if (target.matches('.bx-ui-item-tree-checkbox'))
			{
				setTimeout(() => this.$emit('update:modelValue', collectSelectedCodes(this.$refs.tree as HTMLElement)), 0);
			}
		},
		onKeyDown(event: KeyboardEvent): void
		{
			const root = this.$refs.tree as HTMLElement;
			const target = event.target as HTMLElement;
			const node = target.closest<HTMLElement>('.bx-ui-item-tree-node');
			if (!node)
			{
				return;
			}
			const expander = node.querySelector<HTMLButtonElement>('.bx-ui-item-tree-expander');
			if (event.key === 'ArrowRight' && expander && !node.matches('.expanded'))
			{
				expander.click();
				event.preventDefault();

				return;
			}

			if (event.key === 'ArrowLeft' && expander && node.matches('.expanded'))
			{
				expander.click();
				event.preventDefault();

				return;
			}
			const visible = [...root.querySelectorAll<HTMLInputElement>('.bx-ui-item-tree-checkbox')]
				.filter((checkbox) => checkbox.getClientRects().length > 0);
			const current = visible.indexOf(target as HTMLInputElement);
			let next = -1;
			switch (event.key)
			{
				case 'Home': next = 0; break;
				case 'End': next = visible.length - 1; break;
				case 'ArrowDown': next = current + 1; break;
				case 'ArrowUp': next = current - 1; break;
				default: break;
			}

			if (next >= 0 && next < visible.length)
			{
				visible[next].focus();
				event.preventDefault();
			}
		},
	},
	template: `
		<div class="crm-locations-import__regions-selector">
			<TextSm id="locations-import-regions-heading">
				{{ $Bitrix.Loc.getMessage('CRM_LOCATION_IMPORT_REGIONS') }}
			</TextSm>
			<div ref="tree" role="group" aria-labelledby="locations-import-regions-heading"
				class="crm-locations-import__tree"
				:aria-invalid="Boolean(error)" :aria-describedby="error ? 'locations-import-regions-error' : null">
				<RegionNode v-for="item in items" :key="item.code" :item="item" :selected="modelValue" />
			</div>
			<TextSm v-if="error" id="locations-import-regions-error" role="alert"
				class="crm-locations-import__field-error">{{ error }}</TextSm>
		</div>
	`,
});

const LocationsStatistics = defineComponent({
	name: 'CrmLocationImportStatistics',
	components: { HeadlineSm, TextSm, TextMd },
	props: { statistics: { type: Object, required: true } },
	setup(): Object
	{
		return { formatCount };
	},
	data()
	{
		return { expanded: false, button: null as InstanceType<typeof Button> | null };
	},
	mounted()
	{
		const button = new Button({
			text: message('BY_TYPES'),
			useAirDesign: true,
			size: ButtonSize.SMALL,
			style: AirButtonStyle.OUTLINE,
			onclick: () => {
				this.expanded = !this.expanded;
				this.syncButton();
			},
		});
		this.button = markRaw(button) as unknown as InstanceType<typeof Button>;
		button.renderTo(this.$refs.typesToggle as HTMLElement);
		this.syncButton();
	},
	methods: {
		syncButton(): void
		{
			this.button?.setProps({
				'aria-expanded': String(this.expanded),
				'aria-controls': 'locations-statistics-types',
			});
		},
	},
	template: `
		<section class="crm-locations-import__statistics" :aria-label="$Bitrix.Loc.getMessage('CRM_LOCATION_IMPORT_ARIA_STATISTICS')">
			<div class="crm-locations-import__statistics-header">
				<HeadlineSm tag="h2" accent class="crm-locations-import__statistics-title">
					{{ $Bitrix.Loc.getMessage('CRM_LOCATION_IMPORT_STATISTICS') }}</HeadlineSm>
				<dl class="crm-locations-import__statistics-totals">
					<div class="crm-locations-import__statistics-total"><TextSm tag="dt">{{ $Bitrix.Loc.getMessage('CRM_LOCATION_IMPORT_TOTAL') }}</TextSm>
						<TextMd tag="dd" accent>{{ formatCount(statistics.total) }}</TextMd></div>
					<div class="crm-locations-import__statistics-total"><TextSm tag="dt">{{ $Bitrix.Loc.getMessage('CRM_LOCATION_IMPORT_GROUPS') }}</TextSm>
						<TextMd tag="dd" accent>{{ formatCount(statistics.groups) }}</TextMd></div>
				</dl>
				<div ref="typesToggle" class="crm-locations-import__statistics-toggle"></div>
			</div>
			<dl v-show="expanded" id="locations-statistics-types" class="crm-locations-import__statistics-types">
				<div v-for="type in statistics.types" :key="type.code" class="crm-locations-import__statistics-type">
					<TextSm tag="dt">{{ type.name }}</TextSm><TextMd tag="dd" accent>{{ formatCount(type.count) }}</TextMd>
				</div>
			</dl>
		</section>
	`,
});

const LocationsProgress = defineComponent({
	name: 'CrmLocationImportProgress',
	props: { value: { type: Number, required: true }, label: { type: String, required: true } },
	data()
	{
		return { bar: null as ProgressBar | null };
	},
	watch: {
		value(): void
		{
			this.bar?.update(this.value);
			this.syncAccessibility();
		},
	},
	mounted()
	{
		const container = this.$refs.bar as HTMLElement;
		const size = Number.parseFloat(getComputedStyle(container).getPropertyValue('--ui-size-2xs'));
		this.bar = markRaw(new ProgressBar({ value: this.value, maxValue: 100, size }));
		this.bar.renderTo(container);
		this.syncAccessibility();
	},
	methods: {
		syncAccessibility(): void
		{
			const container = this.bar?.getContainer();
			container?.setAttribute('role', 'progressbar');
			container?.setAttribute('aria-valuemin', '0');
			container?.setAttribute('aria-valuemax', '100');
			container?.setAttribute('aria-valuenow', String(this.value));
			container?.setAttribute('aria-label', this.label);
		},
	},
	template: '<div ref="bar" class="crm-locations-import__progress-bar" />',
});

const App = defineComponent({
	name: 'CrmLocationImportApp',
	components: {
		SourceSelector,
		RegionsSelector,
		LocationsStatistics,
		LocationsProgress,
		UiButton,
		BInput,
		BMenu,
		Checkbox,
		Alert,
		BIcon,
		HeadlineLg,
		HeadlineSm,
		TextSm,
		TextMd,
		TileWidgetComponent,
	},
	props: { bootstrap: { type: Object, required: true } },
	setup(props)
	{
		const bootstrap = props.bootstrap as Bootstrap;
		const uploader = new VueUploaderAdapter({
			multiple: false,
			allowReplaceSingle: true,
			autoUpload: false,
			acceptedFileTypes: ['.csv'],
		});
		uploader.setRemoveFilesFromServerWhenDestroy(false);

		return {
			fileUploader: markRaw(uploader),
			fileItems: uploader.getReactiveItems(),
			api: markRaw(new ImportApi(bootstrap.actions)),
			fileWidgetOptions: markRaw({
				fieldLabel: message('FILE_LABEL'),
				showItemMenuButton: false,
				removeFromServer: false,
			}),
			InputSize,
			AirButtonStyle,
			ButtonSize,
			AlertDesign,
			Outline,
			formatProgress,
		};
	},
	data()
	{
		const bootstrap = this.bootstrap as Bootstrap;
		const depth = bootstrap.depthLevels.find((item) => item.default)?.value ?? '';

		return {
			tab: 'import' as ImportMode,
			status: 'idle' as ImportStatus,
			source: (bootstrap.canUseRemote ? 'remote' : 'file') as ImportSource,
			locationSets: [] as string[],
			depthLimit: depth,
			pack: 'standard',
			timeLimit: String(bootstrap.options.timeLimit),
			additional: [] as string[],
			dropAll: false,
			integrityPreserve: false,
			excludeCountryDistrict: false,
			statisticsRaw: bootstrap.statistics,
			progress: 0,
			executedStage: '',
			nextStage: '',
			errorText: '',
			errors: { file: '', locationSets: '', timeLimit: '' },
			menuOptions: null as Record<string, unknown> | null,
			activeSnapshot: null as ImportSnapshot | null,
			activeMode: 'import' as ImportMode,
			stepNumber: 0,
			stepInFlight: false,
			runId: 0,
			stopRequested: false,
			fileName: '',
		};
	},
	computed: {
		selectedFileId(): string
		{
			return this.fileItems[0]?.id ?? '';
		},
		statistics()
		{
			return statisticsFromSale(this.statisticsRaw);
		},
		depthChoices(): Choice[]
		{
			return [{ value: '', name: message('NO_DEPTH_LIMIT') }, ...(this.bootstrap as Bootstrap).depthLevels];
		},
		depthTitle(): string
		{
			return this.depthChoices.find((item) => String(item.value) === String(this.depthLimit))?.name ?? '';
		},
		packTitle(): string
		{
			return (this.bootstrap as Bootstrap).options.packs.find((item) => item.value === this.pack)?.name ?? '';
		},
		showStreetWarning(): boolean
		{
			const level = (this.bootstrap as Bootstrap).depthLevels
				.find((item) => String(item.value) === String(this.depthLimit));

			return this.source === 'remote' && (this.depthLimit === '' || Boolean(level?.types.includes('STREET')));
		},
		isRunning(): boolean
		{
			return this.status === 'running' || this.status === 'stopping' || this.status === 'confirm';
		},
		executedStageTitle(): string
		{
			if (!this.executedStage)
			{
				return message('PREPARING');
			}

			return message(stageMessageKeys[this.executedStage] ?? 'STAGE_UNKNOWN');
		},
	},
	watch: {
		selectedFileId(): void
		{
			this.errors.file = '';
		},
	},
	methods: {
		loc(key: string): string
		{
			return message(key);
		},
		setTab(tab: ImportMode): void
		{
			if (!this.isRunning && this.tab !== tab)
			{
				this.reset();
				this.tab = tab;
			}
		},
		openChoiceMenu(event: Event, kind: 'depth' | 'pack'): void
		{
			const origin = event.currentTarget as HTMLElement;
			const target = origin.matches('input') ? origin : origin.querySelector('input') ?? origin;
			const choices = kind === 'depth' ? this.depthChoices : (this.bootstrap as Bootstrap).options.packs;
			this.menuOptions = {
				bindElement: target,
				closeOnItemClick: true,
				items: choices.map((choice) => ({
					id: String(choice.value),
					title: choice.name,
					onClick: () => {
						if (kind === 'depth')
						{
							this.depthLimit = String(choice.value);
						}
						else
						{
							this.pack = String(choice.value);
						}
						this.menuOptions = null;
					},
				})),
			};
		},
		additionalId(code: string): string
		{
			const names: Record<string, string> = {
				ZIP: 'import-zip',
				YAMARKET: 'import-yamarket',
				BX_ISO_3166_NUMERIC: 'import-iso',
			};

			return names[code] ?? `import-additional-${code}`;
		},
		toggleAdditional(code: string, checked: boolean): void
		{
			this.additional = checked ? [...this.additional, code] : this.additional.filter((item) => item !== code);
		},
		validate(): boolean
		{
			this.errors = { file: '', locationSets: '', timeLimit: '' };
			const file = this.fileUploader.getUploader().getFiles()[0]?.getBinary();
			if (this.source === 'file' && (!file || !/\.csv$/i.test(file.name)))
			{
				this.errors.file = message('FILE_REQUIRED');
			}

			if (this.source === 'remote' && this.locationSets.length === 0)
			{
				this.errors.locationSets = message('REGIONS_REQUIRED');
			}
			const limit = Number(this.timeLimit);
			if (!Number.isFinite(limit) || limit < 5 || !Number.isInteger(limit))
			{
				this.errors.timeLimit = message('TIME_LIMIT_ERROR');
			}

			return Object.values(this.errors).every((value) => value === '');
		},
		createSnapshot(mode: ImportMode): ImportSnapshot
		{
			return makeSnapshot({
				source: this.source,
				locationSets: mode === 'import' && this.source === 'remote' ? this.locationSets : [],
				depthLimit: mode === 'import' && this.source === 'remote' ? String(this.depthLimit) : '',
				pack: this.pack,
				timeLimit: Number(this.timeLimit),
				additional: mode === 'import' && this.source === 'remote' ? this.additional : [],
				dropAll: mode === 'import' && this.dropAll,
				onlyDeleteAll: mode === 'cleanup',
				integrityPreserve: mode === 'import' && this.source === 'remote' && this.integrityPreserve,
				excludeCountryDistrict: mode === 'import' && this.source === 'remote'
					&& (this.bootstrap as Bootstrap).options.canExcludeCountryDistrict && this.excludeCountryDistrict,
			});
		},
		async requestStart(mode: ImportMode): Promise<void>
		{
			if (this.isRunning || (mode === 'import' && !this.validate()))
			{
				return;
			}
			this.activeSnapshot = this.createSnapshot(mode);
			this.activeMode = mode;
			if ((mode === 'cleanup' || this.activeSnapshot.dropAll) && this.statistics.total > 0)
			{
				this.status = 'confirm';
				this.showConfirmation(mode);

				return;
			}
			await this.start(mode);
		},
		showConfirmation(mode: ImportMode): void
		{
			const description = (this.bootstrap as Bootstrap).firstImport
				? message('CONFIRM_FIRST_IMPORT') : message('CONFIRM_REMOVE');
			const content = Tag.render`<div>${Text.encode(description)}</div>`;
			const needsFocusTrap = !Popup.shouldUseFocusTrapByDefault();
			const restoreFocusId = mode === 'cleanup'
				? 'crm-location-import-cleanup-start' : 'crm-location-import-start';
			let focusTrap: FocusTrap | null = null;
			const dialog = new Dialog({
				title: message(mode === 'import' ? 'CONFIRM_IMPORT_TITLE' : 'CONFIRM_CLEANUP_TITLE'),
				content,
				hasOverlay: true,
				closeByEsc: true,
				closeByClickOutside: true,
				width: Math.min(480, window.innerWidth - 32),
				events: {
					onAfterHide: () => {
						focusTrap?.destroy();
						if (this.status === 'confirm')
						{
							this.status = 'idle';
						}
					},
				},
			} as unknown as DialogOptions);
			const confirm = new Button({
				text: message(mode === 'import' ? 'CONFIRM_IMPORT' : 'CONFIRM_CLEANUP'),
				useAirDesign: true,
				style: AirButtonStyle.FILLED_ALERT,
				onclick: () => {
					dialog.hide();
					void this.start(mode);
				},
			});
			const cancel = new Button({
				text: message('CANCEL'),
				useAirDesign: true,
				style: AirButtonStyle.PLAIN,
				onclick: () => {
					dialog.hide();
					this.status = 'idle';
				},
			});
			dialog.setCenterButtons([confirm, cancel]);
			dialog.show();
			const node = content.closest<HTMLElement>('.ui-system-dialog');
			node?.setAttribute('role', 'alertdialog');
			node?.setAttribute('aria-modal', 'true');
			node?.querySelector('.ui-system-dialog__header-close-btn')?.setAttribute('aria-label', message('CLOSE'));
			const title = node?.querySelector('.ui-system-dialog__header-left > :first-child');
			if (title && node)
			{
				title.id = 'crm-location-import-confirm-title';
				node.setAttribute('aria-labelledby', title.id);
			}

			if (node && needsFocusTrap)
			{
				focusTrap = new FocusTrap(node, {
					initialFocus: () => cancel.render(),
					restoreFocus: () => document.getElementById(restoreFocusId),
				});
				focusTrap.activate();
			}
		},
		async start(mode: ImportMode): Promise<void>
		{
			const runId = ++this.runId;
			this.stopRequested = false;
			this.status = 'running';
			this.tab = mode;
			this.stepNumber = 0;
			this.progress = 0;
			this.executedStage = '';
			this.nextStage = '';
			this.errorText = '';
			if (mode === 'import' && this.source === 'file')
			{
				const selected = this.fileUploader.getUploader().getFiles()[0];
				const binary = selected?.getBinary();
				if (!binary)
				{
					this.status = 'idle';
					this.errors.file = message('FILE_REQUIRED');

					return;
				}
				this.fileName = binary.name;
				try
				{
					await this.api.uploadFile(binary);
				}
				catch (error)
				{
					if (runId !== this.runId)
					{
						return;
					}
					this.status = 'idle';
					this.errors.file = getActionError(error).text || message('UPLOAD_ERROR');

					return;
				}

				if (this.stopRequested)
				{
					this.status = 'stopped';

					return;
				}
			}

			if (runId === this.runId && !this.stopRequested)
			{
				await this.runSteps(runId);
			}
		},
		async runSteps(runId: number): Promise<void>
		{
			if (runId !== this.runId || this.stopRequested)
			{
				return;
			}

			const requestStage = this.nextStage;
			this.stepInFlight = true;
			try
			{
				const result = await this.api.step(this.activeMode, this.stepNumber, this.activeSnapshot!);
				this.stepInFlight = false;
				if (runId !== this.runId)
				{
					return;
				}
				this.executedStage = result.executedStage;
				this.nextStage = result.nextStage;
				this.progress = result.percent;
				const totalCount = result.statistics?.TOTAL?.CNT;
				if (
					(Type.isNumber(totalCount) || (Type.isString(totalCount) && totalCount.trim() !== ''))
					&& Number.isInteger(Number(totalCount))
					&& Number(totalCount) >= 0
				)
				{
					this.statisticsRaw = result.statistics;
				}

				if (shouldMarkChanged(result.executedStage, result.percent))
				{
					this.markChanged();
				}

				if (this.stopRequested)
				{
					this.status = 'stopped';

					return;
				}

				if (result.done || result.percent >= 100)
				{
					this.status = 'done';

					return;
				}
				this.stepNumber++;
			}
			catch (error)
			{
				this.stepInFlight = false;
				if (runId !== this.runId)
				{
					return;
				}
				const actionError = getActionError(error);
				this.executedStage = actionError.executedStage || requestStage;
				if (shouldMarkChanged(this.executedStage, this.progress))
				{
					this.markChanged();
				}
				this.errorText = actionError.text || message('STEP_ERROR');
				this.status = this.stopRequested ? 'stopping' : 'error';
				await this.refreshStatistics();
				if (runId === this.runId)
				{
					this.status = 'error';
				}

				return;
			}

			await this.runSteps(runId);
		},
		async refreshStatistics(): Promise<void>
		{
			try
			{
				this.statisticsRaw = await this.api.statistics();
			}
			catch
			{
				// Preserve the last summary when statistics are unavailable.
			}
		},
		stop(): void
		{
			if (this.status !== 'running')
			{
				return;
			}
			this.stopRequested = true;
			const anticipatedStage = this.stepInFlight && this.stepNumber === 0
				&& (this.activeMode === 'cleanup' || this.activeSnapshot?.dropAll) ? 'DELETE_ALL' : this.nextStage;
			if (shouldMarkChanged(anticipatedStage, this.progress))
			{
				this.markChanged();
			}
			this.status = 'stopping';
		},
		markChanged(): void
		{
			const manager = Reflection.getClass('top.BX.SidePanel.Instance') as typeof SidePanel.Instance | null;
			const slider = (manager ?? SidePanel.Instance).getTopSlider();
			slider?.getData().set('changed', true);
		},
		reset(): void
		{
			if (this.isRunning)
			{
				return;
			}
			this.runId++;
			this.status = 'idle';
			this.progress = 0;
			this.executedStage = '';
			this.nextStage = '';
			this.errorText = '';
			this.errors = { file: '', locationSets: '', timeLimit: '' };
		},
		close(): void
		{
			const manager = Reflection.getClass('top.BX.SidePanel.Instance') as typeof SidePanel.Instance | null;
			const slider = (manager ?? SidePanel.Instance).getTopSlider();
			if (slider)
			{
				slider.close();

				return;
			}
			window.location.assign('/crm/configs/locations/');
		},
	},
	template: `
		<div class="crm-locations-air crm-locations-import --ui-context-content-light">
			<BMenu v-if="menuOptions" :options="menuOptions" @close="menuOptions = null" />
			<div class="crm-locations-air__shell">
				<header class="crm-locations-air__header"><HeadlineLg tag="h1" accent>{{ loc('TITLE') }}</HeadlineLg></header>
				<nav class="crm-locations-air__tabs" :aria-label="loc('ARIA_TABS')">
					<UiButton :text="loc('IMPORT_TAB')" :disabled="isRunning" :size="ButtonSize.MEDIUM"
						:style="tab === 'import' ? AirButtonStyle.SELECTION : AirButtonStyle.PLAIN_NO_ACCENT"
						@click="setTab('import')" />
					<UiButton :text="loc('CLEANUP_TAB')" :disabled="isRunning" :size="ButtonSize.MEDIUM"
						:style="tab === 'cleanup' ? AirButtonStyle.SELECTION : AirButtonStyle.PLAIN_NO_ACCENT"
						@click="setTab('cleanup')" />
				</nav>
				<div class="crm-locations-air__card"><div class="crm-locations-air__content">
					<LocationsStatistics :statistics="statistics" />
					<template v-if="tab === 'import'">
						<template v-if="status === 'idle' || status === 'confirm'">
							<section class="crm-locations-air__section">
								<HeadlineSm tag="h2" accent>{{ loc('SOURCE_HEADING') }}</HeadlineSm>
								<SourceSelector v-model="source" :can-use-remote="bootstrap.canUseRemote" />
								<div v-if="source === 'remote'" class="crm-locations-import__source-fields">
									<RegionsSelector v-model="locationSets" :items="bootstrap.locationSets"
										:error="errors.locationSets" />
								</div>
								<div v-else class="crm-locations-import__source-fields">
									<div role="group" :aria-label="loc('ARIA_FILE_GROUP')" :aria-invalid="Boolean(errors.file)"
										:aria-describedby="errors.file ? 'locations-import-file-error' : null">
										<TextSm class="crm-locations-import__hint">{{ loc('FILE_LABEL') }}</TextSm>
										<TileWidgetComponent :uploader-adapter="fileUploader" :widget-options="fileWidgetOptions" />
										<TextSm v-if="errors.file" id="locations-import-file-error" role="alert"
											class="crm-locations-import__field-error">{{ errors.file }}</TextSm>
									</div>
								<TextSm class="crm-locations-import__hint">{{ loc('FILE_HINT') }}</TextSm>
								</div>
							</section>
							<section v-if="source === 'remote'" class="crm-locations-air__section">
								<HeadlineSm tag="h2" accent>{{ loc('ADDITIONAL_HEADING') }}</HeadlineSm>
								<div class="crm-locations-import__check-list">
									<div v-for="option in bootstrap.options.additional" :key="option.value"
										class="crm-locations-import__check-row">
										<Checkbox :id="additionalId(option.value)" :model-value="additional.includes(option.value)"
											@update:model-value="toggleAdditional(option.value, $event)" />
										<label :for="additionalId(option.value)"><TextMd>{{ option.name }}</TextMd></label>
									</div>
								</div>
							</section>
							<section class="crm-locations-air__section">
								<HeadlineSm tag="h2" accent>{{ loc('PARAMETERS') }}</HeadlineSm>
								<div v-if="source === 'remote'" class="crm-locations-import__grid">
									<div class="crm-locations-import__parameter-fields">
						<BInput :label="loc('DEPTH_LABEL')" :aria-label="loc('ARIA_DEPTH')"
							:model-value="depthTitle" :size="InputSize.Md"
											readonly dropdown @click="openChoiceMenu($event, 'depth')"
											@keydown.enter.prevent="openChoiceMenu($event, 'depth')"
											@keydown.space.prevent="openChoiceMenu($event, 'depth')" />
						<BInput :label="loc('PACK_LABEL')" :aria-label="loc('ARIA_PACK')"
							:model-value="packTitle" :size="InputSize.Md"
											readonly dropdown @click="openChoiceMenu($event, 'pack')"
											@keydown.enter.prevent="openChoiceMenu($event, 'pack')"
											@keydown.space.prevent="openChoiceMenu($event, 'pack')" />
									</div>
								</div>
								<Alert v-if="showStreetWarning" :design="AlertDesign.tintedWarning" role="status"
									class="crm-locations-import__depth-notice"><TextMd>{{ loc('STREET_WARNING') }}</TextMd></Alert>
					<div class="crm-locations-import__grid"><BInput :label="loc('TIME_LIMIT')"
						:aria-label="loc('ARIA_TIME_LIMIT')" v-model="timeLimit"
									type="number" :size="InputSize.Md" :error="errors.timeLimit" required /></div>
								<div class="crm-locations-import__check-list">
									<div v-if="source === 'remote' && bootstrap.options.canExcludeCountryDistrict"
										class="crm-locations-import__check-row"><Checkbox id="import-exclude" v-model="excludeCountryDistrict" />
										<label for="import-exclude"><TextMd>{{ loc('EXCLUDE_DISTRICTS') }}</TextMd></label></div>
									<div class="crm-locations-import__check-row"><Checkbox id="import-drop" v-model="dropAll" />
										<label for="import-drop"><TextMd>{{ loc('DROP_ALL') }}</TextMd></label></div>
									<div v-if="source === 'remote'" class="crm-locations-import__check-row">
										<Checkbox id="import-integrity" v-model="integrityPreserve" />
										<label for="import-integrity"><TextMd>{{ loc('INTEGRITY') }}</TextMd></label></div>
								</div>
							</section>
						</template>
						<template v-else>
							<Alert v-if="status === 'done'" :design="AlertDesign.tintedSuccess"
								class="crm-locations-import__success"><TextMd>{{ loc('IMPORT_DONE') }}</TextMd></Alert>
							<Alert v-if="status === 'error'" :design="AlertDesign.tintedAlert" role="alert"
								class="crm-locations-import__error">
								<div class="crm-locations-import__error-content">
									<BIcon :name="Outline.ALERT" :size="24" color="var(--ui-color-accent-main-alert)" aria-hidden="true" />
									<TextMd>{{ errorText }}</TextMd>
								</div>
							</Alert>
							<section v-if="status !== 'done'" class="crm-locations-import__progress-section">
								<HeadlineSm tag="h2" accent>{{ status === 'stopped' ? loc('IMPORT_STOPPED') : loc('IMPORT_PROGRESS') }}</HeadlineSm>
								<div class="crm-locations-import__progress-caption"><TextMd aria-live="polite">
									{{ status === 'stopping' ? loc('STOPPING_ARIA') : executedStageTitle }}</TextMd>
									<TextMd>{{ formatProgress(progress) }}</TextMd></div>
								<LocationsProgress :value="progress" :label="executedStageTitle" />
							</section>
							<section class="crm-locations-import__summary"><HeadlineSm tag="h2" accent>{{ loc('PARAMETERS') }}</HeadlineSm>
								<dl class="crm-locations-import__summary-list">
									<div class="crm-locations-import__summary-item"><TextSm tag="dt">{{ loc('SOURCE') }}</TextSm>
										<TextMd tag="dd" accent>{{ source === 'remote' ? loc('SOURCE_REMOTE') : loc('SOURCE_FILE') }}</TextMd></div>
									<div v-if="source === 'file'" class="crm-locations-import__summary-item">
										<TextSm tag="dt">{{ loc('FILE_LABEL') }}</TextSm><TextMd tag="dd" accent>{{ fileName }}</TextMd></div>
									<div v-if="source === 'remote'" class="crm-locations-import__summary-item">
										<TextSm tag="dt">{{ loc('DEPTH_SUMMARY') }}</TextSm><TextMd tag="dd" accent>{{ depthTitle }}</TextMd></div>
								</dl>
							</section>
						</template>
					</template>
					<section v-else class="crm-locations-air__section">
						<HeadlineSm tag="h2" accent>{{ status === 'running' ? loc('CLEANUP_PROGRESS') : loc('CLEANUP_TAB') }}</HeadlineSm>
						<TextMd v-if="status === 'idle' || status === 'confirm'" tag="div"
							class="crm-locations-import__cleanup-description">{{ loc('CLEANUP_DESCRIPTION') }}</TextMd>
						<template v-if="status === 'running' || status === 'stopping' || status === 'stopped'">
							<div class="crm-locations-import__progress-caption"><TextMd>{{ loc('CLEANUP_PROGRESS') }}</TextMd>
								<TextMd>{{ formatProgress(progress) }}</TextMd></div>
							<LocationsProgress :value="progress" :label="loc('CLEANUP_PROGRESS')" />
						</template>
						<Alert v-if="status === 'done'" :design="AlertDesign.tintedSuccess"
							class="crm-locations-import__cleanup-description"><TextMd>{{ loc('CLEANUP_DONE') }}</TextMd></Alert>
						<Alert v-if="status === 'error'" :design="AlertDesign.tintedAlert" role="alert"
							class="crm-locations-import__cleanup-description crm-locations-import__error">
							<div class="crm-locations-import__error-content">
								<BIcon :name="Outline.ALERT" :size="24" color="var(--ui-color-accent-main-alert)" aria-hidden="true" />
								<TextMd>{{ errorText }}</TextMd>
							</div>
						</Alert>
						<UiButton id="crm-location-import-cleanup-start"
							v-if="status === 'idle' || status === 'confirm' || status === 'error'" :text="loc('CLEANUP_START')"
							:style="AirButtonStyle.FILLED_ALERT" :size="ButtonSize.MEDIUM" @click="requestStart('cleanup')" />
					</section>
				</div></div>
			</div>
			<footer class="crm-locations-air__footer"><div class="crm-locations-air__actions">
				<template v-if="tab === 'import'">
					<template v-if="status === 'idle' || status === 'confirm'">
						<UiButton id="crm-location-import-start" :text="loc('START_IMPORT')"
							:style="AirButtonStyle.FILLED" :size="ButtonSize.MEDIUM"
							:disabled="status === 'confirm'" @click="requestStart('import')" />
						<UiButton :text="loc('CANCEL')" :style="AirButtonStyle.PLAIN" :size="ButtonSize.MEDIUM" @click="close" />
					</template>
					<UiButton v-else-if="status === 'running'" :text="loc('STOP_IMPORT')"
						:style="AirButtonStyle.FILLED" :size="ButtonSize.MEDIUM" @click="stop" />
					<UiButton v-else-if="status === 'stopping'" :text="loc('STOPPING_ARIA')"
						:style="AirButtonStyle.FILLED" :size="ButtonSize.MEDIUM" disabled />
					<template v-else-if="status === 'stopped' || status === 'error'">
						<UiButton :text="loc('RESTART')" :style="AirButtonStyle.FILLED" :size="ButtonSize.MEDIUM"
							@click="requestStart('import')" />
						<UiButton :text="loc('CLOSE')" :style="AirButtonStyle.PLAIN" :size="ButtonSize.MEDIUM" @click="close" />
						<UiButton :text="loc('CHANGE_PARAMETERS')" :style="AirButtonStyle.PLAIN" :size="ButtonSize.MEDIUM"
							@click="reset" />
					</template>
					<template v-else-if="status === 'done'"><UiButton :text="loc('CLOSE')" :style="AirButtonStyle.FILLED"
						:size="ButtonSize.MEDIUM" @click="close" />
						<UiButton :text="loc('NEW_IMPORT')" :style="AirButtonStyle.PLAIN" :size="ButtonSize.MEDIUM"
							@click="reset" /></template>
				</template>
				<template v-else><UiButton :text="status === 'done' ? loc('CLOSE') : loc('CANCEL')"
						:style="status === 'done' ? AirButtonStyle.FILLED : AirButtonStyle.PLAIN"
						:size="ButtonSize.MEDIUM" :disabled="isRunning" @click="close" /></template>
			</div></footer>
		</div>
	`,
});

const mountedContainers = new WeakSet<HTMLElement>();

export function mountLocationImport(): void
{
	const target = document.getElementById('crm-location-import');
	const data = document.getElementById('crm-location-import-bootstrap');
	if (!target || !data?.textContent || mountedContainers.has(target))
	{
		return;
	}

	const resize = (): void => {
		Dom.style(target, '--crm-location-import-height', `${window.innerHeight - target.getBoundingClientRect().top}px`);
	};
	resize();
	CoreEvent.bind(window, 'resize', resize);
	const bootstrap = JSON.parse(data.textContent) as Bootstrap;
	BitrixVue.createApp(App, { bootstrap }).mount(target);
	mountedContainers.add(target);
}
