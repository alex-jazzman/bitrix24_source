/**
 * @module bitrix-gpt/voice-widget/src/presenter
 */
jn.define('bitrix-gpt/voice-widget/src/presenter', (require, exports, module) => {
	const { INITIAL_SHEET_HEIGHT, MAX_SHEET_SCREEN_RATIO } = require('bitrix-gpt/voice-widget/src/constants');
	const { BottomSheet } = require('bottom-sheet');
	const { getMediumHeight } = require('utils/page-manager');
	const { VoiceWidget } = require('bitrix-gpt/voice-widget/src/view');

	/** One presenter belongs to one screen host. */
	class VoiceWidgetPresenter
	{
		constructor({ session, parentWidget = PageManager, widgetCode, ...props })
		{
			this.session = session;
			this.parentWidget = parentWidget;
			this.widgetCode = widgetCode;
			this.props = props;
			this.widget = null;
			this.defaultHeight = Math.min(INITIAL_SHEET_HEIGHT, Math.floor(device.screen.height * MAX_SHEET_SCREEN_RATIO));
			this.height = this.defaultHeight;
			this.viewRevision = 0;
			this.opening = false;
			this.closing = false;
			this.disposed = false;
			this.keepScreenOn = false;
			this.closed = Promise.resolve();
			this.unsubscribe = session.subscribe((snapshot) => this.syncVisibility(snapshot));
			this.syncVisibility(session.getSnapshot());
		}

		async syncVisibility(snapshot)
		{
			if (this.disposed)
			{
				return;
			}

			this.syncKeepScreenOn(snapshot);

			if (!snapshot.visible)
			{
				if (this.widget && !this.closing)
				{
					this.closing = true;
					this.widget.close();
				}

				return;
			}

			if (snapshot.phase !== 'answer' || snapshot.sending)
			{
				this.setHeight(this.defaultHeight);
			}

			if (this.widget || this.opening)
			{
				return;
			}

			this.opening = true;
			const viewRevision = ++this.viewRevision;
			this.closed = new Promise((resolve) => {
				this.resolveClosed = resolve;
			});
			let widget = null;
			try
			{
				const sheet = new BottomSheet({
					component: this.createView({
						...this.props,
						session: this.session,
						onCollapse: () => this.session.collapse(),
						onContentHeightChange: (height, answerRevision) => {
							const current = this.session.getSnapshot();
							if (viewRevision === this.viewRevision && !this.disposed && !this.closing
								&& current.visible && current.phase === 'answer' && !current.sending
								&& current.answerRevision === answerRevision)
							{
								this.setHeight(getMediumHeight({ height }));
							}
						},
						isBottomSheet: true,
					}),
				})
					.setParentWidget(this.parentWidget)
					.setMediumPositionHeight(this.height);
				sheet.widgetOptions.backdrop.disableTopInset = true;
				sheet.widgetOptions.code = this.widgetCode;
				widget = await sheet.open();
			}
			catch (error)
			{
				console.error(error);
			}
			finally
			{
				this.opening = false;
			}

			if (!widget)
			{
				this.resolveClosed();
				if (!this.disposed)
				{
					this.session.collapse();
				}

				return;
			}

			this.widget = widget;
			this.syncKeepScreenOn(this.session.getSnapshot());
			this.props.onWidgetChanged?.(widget);
			this.applyHeight();
			widget.setListener((event) => {
				if (event === 'onViewRemoved')
				{
					this.syncKeepScreenOn();
					const closedProgrammatically = this.closing;
					this.widget = null;
					this.height = this.defaultHeight;
					this.viewRevision++;
					this.closing = false;
					this.props.onWidgetChanged?.(null);
					this.resolveClosed();
					if (!closedProgrammatically && !this.disposed)
					{
						this.session.collapse('gesture');
					}
					else
					{
						this.syncVisibility(this.session.getSnapshot());
					}
				}
			});
			if (this.disposed || !this.session.getSnapshot().visible)
			{
				this.closing = true;
				widget.close();
			}
		}

		syncKeepScreenOn(snapshot = null)
		{
			const enabled = Boolean(snapshot?.visible && snapshot.phase === 'recording' && this.widget && !this.disposed);
			if (this.keepScreenOn !== enabled)
			{
				device.setIdleTimerDisabled?.(enabled);
				this.keepScreenOn = enabled;
			}
		}

		setHeight(height)
		{
			if (!Number.isFinite(height) || height <= 0)
			{
				return;
			}

			const nextHeight = Math.min(this.defaultHeight, Math.ceil(height));
			if (this.height !== nextHeight)
			{
				this.height = nextHeight;
				this.applyHeight();
			}
		}

		applyHeight()
		{
			if (this.widget)
			{
				// iOS resizes content only within the configured medium position.
				this.widget.setBottomSheetParams({ mediumPositionHeight: this.height });
				this.widget.setBottomSheetHeight(this.height);
			}
		}

		/** @param {VoiceWidgetProps} props */
		createView(props)
		{
			return new VoiceWidget(props);
		}

		/** @return {Promise<void>} */
		whenClosed()
		{
			return this.closed;
		}

		dispose()
		{
			this.disposed = true;
			this.syncKeepScreenOn();
			this.unsubscribe();
			this.closing = true;
			this.widget?.close();
		}
	}

	module.exports = { VoiceWidgetPresenter };
});
