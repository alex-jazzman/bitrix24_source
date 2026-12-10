/**
 * @module settings-v2/notification-schedule/src/exceptions-page
 */
jn.define('settings-v2/notification-schedule/src/exceptions-page', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { Card } = require('ui-system/layout/card');
	const { Switcher, SwitcherSize } = require('ui-system/blocks/switcher');
	const { IconView, Icon } = require('ui-system/blocks/icon');
	const { Text3, Text5 } = require('ui-system/typography/text');
	const { Color, Component, Indent } = require('tokens');

	const SOURCE_ICON_ALIASES = {
		feed: Icon.NEWSFEED,
		im: Icon.CHATS,
		chat: Icon.CHATS,
		telephony: Icon.TELEPHONY,
		phone: Icon.PHONE_UP,
		rest: Icon.MARKET,
		market: Icon.MARKET,
	};

	const createSourceIconProps = (source) => {
		const props = {
			testId: `exc-${source.id}-icon`,
			style: { width: 24, height: 24 },
		};

		if (source.icon.type === 'uri')
		{
			return { ...props, uri: source.icon.value, resizeMode: 'contain' };
		}

		const enumKey = String(source.icon.value).toUpperCase();
		const icon = SOURCE_ICON_ALIASES[source.icon.value]
			?? (Icon.hasEnum(enumKey) ? Icon.getEnum(enumKey) : Icon.BELL)
		;

		return { ...props, icon, size: 24, color: Color.base2 };
	};
	const createSourceIcon = (source) => source.icon.type === 'uri'
		? Image(createSourceIconProps(source))
		: IconView(createSourceIconProps(source))
	;
	const createExceptionSwitchProps = ({ source, checked, locked }) => ({
		testId: `exc-${source.id}_toggle`,
		checked,
		disabled: locked,
		useState: false,
		size: SwitcherSize.XL,
		onClick: null,
	});
	const createExceptionSwitchTargetProps = ({ source, checked, locked, onChange }) => ({
		testId: `exc-${source.id}-toggle-target`,
		onClick: () => {
			if (!locked)
			{
				onChange(source.id, !checked);
			}
		},
		style: {
			width: SwitcherSize.XL.getWidth(),
			height: 44,
			alignItems: 'center',
			justifyContent: 'center',
		},
	});

	const getAvailableSourceIds = (snapshot) => new Set((snapshot?.sources ?? []).map((source) => source.id));
	const normalizeSelectedExceptionIds = (snapshot, selectedIds) => {
		const availableIds = getAvailableSourceIds(snapshot);

		return [...new Set(selectedIds)].filter((id) => availableIds.has(id));
	};
	const resolveDisplayedExceptionIds = (snapshot, draft, isSynchronized = true) => normalizeSelectedExceptionIds(
		snapshot,
		isSynchronized && draft ? draft.exceptionSourceIds : snapshot.exceptionSourceIds,
	);

	class ExceptionsList extends PureComponent
	{
		constructor(props)
		{
			super(props);
			this.initializeState(props);
		}

		componentWillReceiveProps(props)
		{
			this.initializeState(props);
		}

		initializeState(props)
		{
			const { snapshot, draft, isSynchronized } = props;
			this.state = {
				selectedIds: resolveDisplayedExceptionIds(snapshot, draft, isSynchronized),
			};
		}

		render()
		{
			const {
				snapshot,
				locked,
			} = this.props;
			if (snapshot.sources.length === 0)
			{
				return null;
			}

			const selectedIds = new Set(this.state.selectedIds);

			return Card(
				{
					testId: 'exceptions-list-card',
					selected: false,
					border: true,
					excludePaddingSide: { all: true },
				},
				...snapshot.sources.map((source, index) => this.renderSource({
					source,
					checked: selectedIds.has(source.id),
					locked,
					isLast: index === snapshot.sources.length - 1,
				})),
			);
		}

		renderSource({ source, checked, locked, isLast })
		{
			return View(
				{
					testId: `exc-${source.id}`,
					style: {
						flexDirection: 'row',
						alignItems: 'center',
						paddingLeft: Component.cardPaddingLr.toNumber(),
						paddingRight: Indent.XL3.toNumber(),
						paddingVertical: Indent.XL.toNumber(),
						borderBottomWidth: isLast ? 0 : 1,
						borderBottomColor: Color.bgSeparatorPrimary.toHex(),
					},
				},
				createSourceIcon(source),
				View(
					{
						testId: `exc-${source.id}-body`,
						style: {
							flex: 1,
							minWidth: 0,
							marginLeft: Indent.XL.toNumber(),
							marginRight: Indent.XL.toNumber(),
						},
					},
					Text3({
						testId: `exc-${source.id}-title`,
						text: source.label,
						numberOfLines: 1,
					}),
					source.description ? Text5({
						testId: `exc-${source.id}-description`,
						text: source.description,
						color: Color.base3,
						numberOfLines: 2,
					}) : null,
				),
				View(
					{
						testId: `exc-${source.id}-toggle-container`,
						style: {
							position: 'relative',
							width: SwitcherSize.XL.getWidth(),
							height: 44,
							alignItems: 'center',
							justifyContent: 'center',
						},
					},
					View(
						createExceptionSwitchTargetProps({
							source,
							checked,
							locked,
							onChange: this.handleChange,
						}),
						Switcher(createExceptionSwitchProps({ source, checked, locked })),
					),
				),
			);
		}

		handleChange = (sourceId, checked) => {
			const selectedIds = new Set(this.state.selectedIds);
			if (checked)
			{
				selectedIds.add(sourceId);
			}
			else
			{
				selectedIds.delete(sourceId);
			}
			this.setState({ selectedIds: [...selectedIds] });
			this.props.onChange(sourceId, checked);
		};
	}

	module.exports = {
		ExceptionsList,
		createExceptionSwitchProps,
		createExceptionSwitchTargetProps,
		createSourceIcon,
		createSourceIconProps,
		getAvailableSourceIds,
		normalizeSelectedExceptionIds,
		resolveDisplayedExceptionIds,
	};
});
