/**
 * @module settings-v2/diagnostic-log/src/page
 */
jn.define('settings-v2/diagnostic-log/src/page', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Color, Indent } = require('tokens');
	const { confirmDestructiveAction } = require('alert');
	const { showErrorToast, showToast } = require('toast');
	const { copyToClipboard } = require('utils/copy');
	const { Box } = require('ui-system/layout/box');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { DateTimeInput, DatePickerType } = require('ui-system/form/inputs/datetime');
	const { Text4 } = require('ui-system/typography/text');

	const COPY_BLOCKED_ERROR_CODE = 1;

	class DiagnosticLogPage extends LayoutComponent
	{
		/**
		 * @param {SettingPageComponentProps & {
		 *     model: {
		 *         getDefaultPeriod: function(): { fromSeconds: number, toSeconds: number },
		 *         loadCount: function(): Promise<number>,
		 *         prepareCopy: function({ fromSeconds: number, toSeconds: number }):
		 *             Promise<{ text: string, copied: number, total: number } | null>,
		 *         clear: function(): Promise<number>,
		 *     },
		 * }} props
		 */
		constructor(props)
		{
			super(props);

			this.mounted = false;
			this.state = {
				period: props.model.getDefaultPeriod(),
				count: null,
				isCopying: false,
				isClearing: false,
			};
		}

		componentDidMount()
		{
			this.mounted = true;
			void this.loadCount();
		}

		componentWillUnmount()
		{
			this.mounted = false;
		}

		async loadCount()
		{
			try
			{
				const count = await this.props.model.loadCount();
				this.#setStateIfMounted({ count });
			}
			catch (error)
			{
				this.#showLoadError(error);
			}
		}

		changeFrom = (fromSeconds) => {
			this.setState({ period: { ...this.state.period, fromSeconds } });
		};

		changeTo = (toSeconds) => {
			this.setState({ period: { ...this.state.period, toSeconds } });
		};

		copy = async () => {
			const { period } = this.state;
			this.setState({ isCopying: true });
			try
			{
				await this.#copyPeriod(period);
			}
			finally
			{
				this.#setStateIfMounted({ isCopying: false });
			}
		};

		async #copyPeriod(period)
		{
			let exported = null;
			try
			{
				exported = await this.props.model.prepareCopy(period);
			}
			catch (error)
			{
				this.#showLoadError(error);

				return;
			}

			if (exported === null)
			{
				this.#showCopyError();

				return;
			}

			if (exported.total === 0)
			{
				showToast({ message: Loc.getMessage('SETTINGS_V2_DIAGNOSTIC_LOG_EMPTY_PERIOD') }, this.props.layout);

				return;
			}

			try
			{
				await copyToClipboard(exported.text, this.#getCopiedTitle(exported));
			}
			catch (error)
			{
				// utils/copy explains only the copy ban of the portal to the user
				if (error?.code !== COPY_BLOCKED_ERROR_CODE)
				{
					this.#showCopyError();
				}
			}
		}

		#getCopiedTitle({ copied, total })
		{
			if (copied < total)
			{
				return Loc.getMessage('SETTINGS_V2_DIAGNOSTIC_LOG_COPIED_PARTIAL', {
					'#COPIED#': copied,
					'#TOTAL#': total,
				});
			}

			return Loc.getMessage('SETTINGS_V2_DIAGNOSTIC_LOG_COPIED');
		}

		confirmClear = () => {
			confirmDestructiveAction({
				title: Loc.getMessage('SETTINGS_V2_DIAGNOSTIC_LOG_CLEAR_CONFIRM_TITLE'),
				description: Loc.getMessage('SETTINGS_V2_DIAGNOSTIC_LOG_CLEAR_CONFIRM_DESCRIPTION'),
				destructionText: Loc.getMessage('SETTINGS_V2_DIAGNOSTIC_LOG_CLEAR_CONFIRM_BUTTON'),
				onDestruct: this.clear,
			});
		};

		clear = async () => {
			this.setState({ isClearing: true });
			try
			{
				const count = await this.props.model.clear();
				this.#setStateIfMounted({ count, isClearing: false });
			}
			catch (error)
			{
				console.error(error);
				showErrorToast({}, this.props.layout);
				this.#setStateIfMounted({ isClearing: false });
			}
		};

		#showLoadError(error)
		{
			console.error(error);
			showErrorToast({ message: Loc.getMessage('SETTINGS_V2_DIAGNOSTIC_LOG_LOAD_ERROR') }, this.props.layout);
		}

		#showCopyError()
		{
			showErrorToast({ message: Loc.getMessage('SETTINGS_V2_DIAGNOSTIC_LOG_COPY_ERROR') }, this.props.layout);
		}

		#setStateIfMounted(state)
		{
			if (this.mounted)
			{
				this.setState(state);
			}
		}

		render()
		{
			const { period, isCopying, isClearing } = this.state;

			return Box(
				{
					testId: 'diagnostic-log',
					withPaddingHorizontal: true,
				},
				this.#renderDateInput({
					testId: 'diagnostic-log-from',
					label: Loc.getMessage('SETTINGS_V2_DIAGNOSTIC_LOG_FROM'),
					value: period.fromSeconds,
					onChange: this.changeFrom,
				}),
				this.#renderDateInput({
					testId: 'diagnostic-log-to',
					label: Loc.getMessage('SETTINGS_V2_DIAGNOSTIC_LOG_TO'),
					value: period.toSeconds,
					onChange: this.changeTo,
				}),
				Button({
					testId: 'diagnostic-log-copy',
					text: Loc.getMessage('SETTINGS_V2_DIAGNOSTIC_LOG_COPY'),
					design: ButtonDesign.FILLED,
					size: ButtonSize.L,
					stretched: true,
					loading: isCopying,
					onClick: this.copy,
					style: { marginTop: Indent.XL.toNumber() },
				}),
				this.#renderCounter(),
				Button({
					testId: 'diagnostic-log-clear',
					text: Loc.getMessage('SETTINGS_V2_DIAGNOSTIC_LOG_CLEAR'),
					design: ButtonDesign.PLAIN,
					color: Color.accentMainAlert,
					size: ButtonSize.L,
					stretched: true,
					loading: isClearing,
					onClick: this.confirmClear,
					style: { marginTop: Indent.M.toNumber() },
				}),
			);
		}

		#renderDateInput({ testId, label, value, onChange })
		{
			return DateTimeInput({
				testId,
				label,
				value,
				onChange,
				enableTime: false,
				datePickerType: DatePickerType.DATE,
				style: { marginTop: Indent.XL.toNumber() },
			});
		}

		#renderCounter()
		{
			const { count } = this.state;
			if (count === null)
			{
				return null;
			}

			return Text4({
				testId: 'diagnostic-log-counter',
				text: Loc.getMessagePlural('SETTINGS_V2_DIAGNOSTIC_LOG_COUNTER', count, { '#COUNT#': count }),
				color: Color.base2,
				style: { marginTop: Indent.XL2.toNumber() },
			});
		}
	}

	module.exports = { DiagnosticLogPage };
});
