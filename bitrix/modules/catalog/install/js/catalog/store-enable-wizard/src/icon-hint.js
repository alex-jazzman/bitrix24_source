import { BIcon, Set } from 'ui.icon-set.api.vue';
import { Dom, Event, Loc, Tag } from 'main.core';
import 'ui.hint';

let hintCounter = 0;

const IconHint = {
	components: {
		BIcon,
	},
	props: {
		title: {
			type: String,
		},
		helpLink: {
			type: String,
		},
	},
	data()
	{
		hintCounter++;

		return {
			timer: null,
			descriptionId: `inventory-management-icon-hint-${hintCounter}`,
		};
	},
	created()
	{
		this.popupContainer = null;
		this.hint = BX.UI.Hint.createInstance({
			popupParameters: {
				maxWidth: 430,
				className: 'inventory-management__popup-hint',
				borderRadius: '10px',
				autoHide: true,
			},
		});
	},
	beforeUnmount()
	{
		this.hint.hide();
	},
	computed: {
		set()
		{
			return Set;
		},
		plainText(): string
		{
			return (this.title || '').replace('[link]', '').replace('[/link]', '');
		},
		getContent()
		{
			return Tag.render`
				<div>
					${this.title
					.replace(
						'[link]',
						`<a class="inventory-management__popup-link --hint-link" onclick="if(top.BX.Helper) { top.BX.Helper.show('${this.helpLink}'); event.preventDefault(); }" href="#">`,
					)
					.replace('[/link]', '</a>')}
				</div>		
			`;
		},
	},
	methods: {
		mouseenter(ev)
		{
			this.hint.show(ev.currentTarget, this.getContent.outerHTML);
			this.bindPopupContainer();
		},
		bindPopupContainer()
		{
			// The hint popup is owned by ui.hint: look it up among the visible hint popups of the document.
			const containers = [...document.querySelectorAll('.inventory-management__popup-hint')]
				.filter((node) => Dom.style(node, 'display') !== 'none')
			;
			this.popupContainer = containers.at(-1) ?? null;
			if (this.popupContainer)
			{
				// Unbinding first keeps the listeners single: the popup container is reused between shows.
				Event.unbind(this.popupContainer, 'focusout', this.onFocusOut);
				Event.unbind(this.popupContainer, 'keydown', this.onHintKeydown);
				Event.bind(this.popupContainer, 'focusout', this.onFocusOut);
				Event.bind(this.popupContainer, 'keydown', this.onHintKeydown);
			}
		},
		hideHint()
		{
			this.hint.hide();
		},
		getHintLink(): ?HTMLElement
		{
			return this.popupContainer?.querySelector('a[href]') ?? null;
		},
		isInsideHint(node: ?Node): boolean
		{
			return Boolean(node) && (this.$refs.hintNode.contains(node) || Boolean(this.popupContainer?.contains(node)));
		},
		onTriggerKeydown(event: KeyboardEvent)
		{
			if (event.key !== 'Tab' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey)
			{
				return;
			}

			// The hint lives at the end of the document: lead Tab from the trigger into its link.
			const link = this.getHintLink();
			if (link)
			{
				event.preventDefault();
				link.focus();
			}
		},
		onHintKeydown(event: KeyboardEvent)
		{
			if (event.key === 'Escape')
			{
				event.preventDefault();
				this.hideHint();
				this.$refs.hintNode.focus();
			}
			else if (event.key === 'Tab' && event.shiftKey)
			{
				event.preventDefault();
				this.$refs.hintNode.focus();
			}
		},
		onFocusOut(event: FocusEvent)
		{
			if (!this.isInsideHint(event.relatedTarget))
			{
				this.hideHint();
			}
		},
		getAccessibleName(): string
		{
			return Loc.getMessage('CATALOG_STORE_ENABLE_WIZARD_HINT_ARIA');
		},
	},
	template: `
		<button
			type="button"
			@mouseenter="mouseenter"
			@focus="mouseenter"
			@click="mouseenter"
			@blur="onFocusOut"
			@keydown="onTriggerKeydown"
			@keydown.esc="hideHint"
			class="inventory-management__icon-hint"
			:aria-label="getAccessibleName()"
			:aria-describedby="descriptionId"
			ref="hintNode"
			>
			<BIcon :name="set.HELP" :size="23" color="var(--ui-color-base-40)" aria-hidden="true"></BIcon>
			<span :id="descriptionId" class="inventory-management__visually-hidden">{{ plainText }}</span>
		</button>
	`,
};

export {
	IconHint,
};
