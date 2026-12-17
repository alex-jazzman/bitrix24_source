/**
 * @module demo-activation/success
 */
jn.define('demo-activation/success', (require, exports, module) => {
	const { BottomSheet } = require('bottom-sheet');
	const { ComponentHelper } = require('helpers/component');
	const { Color, Indent } = require('tokens');
	const { Loc } = require('loc');
	const { makeLibraryImagePath } = require('asset-manager');
	const { Box } = require('ui-system/layout/box');
	const { BoxFooter } = require('ui-system/layout/dialog-footer');
	const { StatusBlock } = require('ui-system/blocks/status-block');
	const { Text5 } = require('ui-system/typography/text');
	const { Button, ButtonSize, ButtonDesign } = require('ui-system/form/buttons');
	const { PropTypes } = require('utils/validation');

	/**
	 * @extends {LayoutComponent<DemoActivationSuccessProps>}
	 */
	class DemoActivationSuccess extends LayoutComponent
	{
		/**
		 * @param {PageManager} parentWidget
		 * @param {object} [options]
		 * @param {boolean} [options.skipRelogin] pass true when nothing was activated on the server
		 */
		static open(parentWidget = PageManager, { skipRelogin = false } = {})
		{
			const portalId = currentDomain;
			const userId = env.userId;
			let component = null;
			const sheet = DemoActivationSuccess.#createSheet((layout) => {
				if (portalId !== currentDomain || String(userId) !== String(env.userId))
				{
					throw new Error('Demo activation scope changed');
				}

				component = new DemoActivationSuccess({ layout, skipRelogin });
				component.portalId = portalId;
				component.userId = userId;

				return component;
			})
				.setParentWidget(parentWidget)
			;

			return sheet.openOrThrow().catch(async (error) => {
				component?.cancelRelogin();
				await sheet.close();
				console.error(error);

				return null;
			});
		}

		/**
		 * Schedule a root UI component from a background context.
		 * The native openComponent API does not report asynchronous opening failures.
		 * @returns {boolean} whether the dispatch was accepted, not whether the view mounted
		 */
		static openComponent(scope)
		{
			if (scope?.portalId !== currentDomain || String(scope?.userId) !== String(env.userId))
			{
				return false;
			}

			const sheet = DemoActivationSuccess.#createSheet();
			ComponentHelper.openLayout({
				name: 'demo-activation-success',
				canOpenInDefault: true,
				widgetParams: sheet.widgetOptions,
				componentParams: { scope },
			});

			return true;
		}

		static showComponent(layout, scope)
		{
			const isCurrent = () => scope?.portalId === currentDomain
				&& String(scope?.userId) === String(env.userId);
			if (!isCurrent())
			{
				layout.close();

				return;
			}

			let component = null;
			try
			{
				component = new DemoActivationSuccess({ layout });
				layout.showComponent(component);
			}
			catch (error)
			{
				component?.cancelRelogin();
				console.error(error);
				layout.close(() => {
					if (isCurrent())
					{
						Application.clearCache();
						Application.relogin();
					}
				});
			}
		}

		static #createSheet(component = null)
		{
			return new BottomSheet({ component })
				.setMediumPositionHeight(460)
				.disableSwipe()
			;
		}

		constructor(props)
		{
			super(props);
			this.portalId = currentDomain;
			this.userId = env.userId;
			this.dismissed = false;
		}

		componentDidMount()
		{
			this.props.layout.on('onViewHidden', () => this.#onDismiss());
		}

		render()
		{
			return Box(
				{
					backgroundColor: Color.bgContentPrimary,
					footer: BoxFooter(
						{
							safeArea: true,
						},
						Text5({
							testId: 'DEMO_ACTIVATION_SUCCESS_FOOTNOTE',
							text: Loc.getMessage('DEMO_ACTIVATION_SUCCESS_FOOTNOTE'),
							color: Color.base3,
							style: {
								textAlign: 'center',
								marginBottom: Indent.M.toNumber(),
							},
						}),
						Button({
							testId: 'DEMO_ACTIVATION_SUCCESS_BUTTON_OK',
							text: Loc.getMessage('DEMO_ACTIVATION_SUCCESS_BUTTON_OK'),
							size: ButtonSize.L,
							stretched: true,
							style: {
								marginBottom: Indent.L.toNumber(),
							},
							onClick: () => this.#onDismiss(),
						}),
						Button({
							testId: 'DEMO_ACTIVATION_SUCCESS_BUTTON_MORE',
							text: Loc.getMessage('DEMO_ACTIVATION_SUCCESS_BUTTON_MORE'),
							size: ButtonSize.L,
							design: ButtonDesign.PLAN_ACCENT,
							stretched: true,
							onClick: () => helpdesk.openHelpArticle('22476482', 'helpdesk'),
						}),
					),
				},
				StatusBlock({
					testId: 'DEMO_ACTIVATION_SUCCESS',
					title: Loc.getMessage('DEMO_ACTIVATION_SUCCESS_TITLE'),
					description: Loc.getMessage('DEMO_ACTIVATION_SUCCESS_DESCRIPTION_MSGVER_1'),
					descriptionColor: Color.base1,
					image: Image({
						style: {
							width: 128,
							height: 128,
						},
						resizeMode: 'contain',
						uri: makeLibraryImagePath('demo-activation-success.png', 'volumetric'),
					}),
				}),
			);
		}

		cancelRelogin()
		{
			this.dismissed = true;
		}

		#onDismiss()
		{
			if (this.dismissed)
			{
				return;
			}

			this.dismissed = true;
			if (this.portalId !== currentDomain || String(this.userId) !== String(env.userId))
			{
				return;
			}

			// Relogin is what picks up the new rights, so it is skipped only when the caller
			// knows nothing was activated — the flag of the caller's own demo mode is not
			// readable here: this screen is shared with the real activation in plan-restriction.
			if (this.props.skipRelogin)
			{
				this.props.layout.close?.();

				return;
			}

			this.relogin();
		}

		relogin()
		{
			Application.clearCache();
			Application.relogin();
		}
	}

	DemoActivationSuccess.propTypes = {
		layout: PropTypes.object.isRequired,
		skipRelogin: PropTypes.bool,
	};

	module.exports = { DemoActivationSuccess };
});
