/**
 * @module bizproc/workflow/info
 */
jn.define('bizproc/workflow/info', (require, exports, module) => {
	const { Color } = require('tokens');
	const { ajaxPublicErrorHandler } = require('error');
	const { Loc } = require('loc');
	const { requireLazyBatch } = require('require-lazy');

	const { PureComponent } = require('layout/pure-component');

	const { handleNetworkError } = require('bizproc/helper/network-error');
	const { WorkflowDetailsSkeleton } = require('bizproc/skeleton');
	const { WorkflowDetails } = require('bizproc/workflow/details');
	const { TaskDetails } = require('bizproc/task/details');

	class WorkflowInfo extends PureComponent
	{
		/**
		 * @param {WorkflowInfoProps} props
		 * @param {object} [layout]
		 */
		static async open(props, layout = PageManager)
		{
			const extensions = await requireLazyBatch(['in-app-url/widget-presenter', 'in-app-url/presentation']);
			const { WidgetPresenter } = extensions.get('in-app-url/widget-presenter') ?? {};
			const { Presentation } = extensions.get('in-app-url/presentation') ?? {};

			if (!WidgetPresenter || !Presentation)
			{
				return WorkflowInfo.#openLegacy(props, layout);
			}

			// the caller decides what a failure means: a link falls back to the portal page
			return new WidgetPresenter()
				.setPresentation(Presentation.resolve(props.presentation, Presentation.MODAL))
				.setParentWidget(layout)
				// the setter defaults to true, and only a link may claim the active stack
				.setCanOpenInDefault(props.canOpenInDefault ?? false)
				.setTitleParams({
					text: props.title || Loc.getMessage('M_BP_WORKFLOW_INFO_WIDGET_TITLE'),
					textColor: Color.base4.toHex(),
					type: 'dialog',
				})
				.setWidgetSettings({
					backdrop: {
						mediumPositionPercent: 90,
						onlyMediumPosition: true,
						swipeAllowed: true,
						swipeContentAllowed: true,
						horizontalSwipeAllowed: false,
						hideNavigationBar: false,
					},
				})
				.setComponent((readyLayout) => WorkflowInfo.#create(props, layout, readyLayout))
				.open();
		}

		static #openLegacy(props, layout)
		{
			return layout.openWidget(
				'layout',
				{
					modal: true,
					titleParams: {
						text: props.title || Loc.getMessage('M_BP_WORKFLOW_INFO_WIDGET_TITLE'),
						textColor: Color.base4.toHex(),
						type: 'dialog',
					},
					backdrop: {
						mediumPositionPercent: 90,
						onlyMediumPosition: true,
						swipeAllowed: true,
						swipeContentAllowed: true,
						horizontalSwipeAllowed: false,
						hideNavigationBar: false,
					},
				},
			).then((readyLayout) => {
				readyLayout.showComponent(WorkflowInfo.#create(props, layout, readyLayout));
			});
		}

		static #create(props, parentLayout, layout)
		{
			return new WorkflowInfo({
				uid: props.uid || null,
				workflowId: props.workflowId || null,
				parentLayout,
				layout,
				taskId: props.taskId || null,
				targetUserId: props.targetUserId || null,
				readOnlyTimeline: props.readOnlyTimeline || false,
				showNotifications: props.showNotifications || false,
			});
		}

		constructor(props)
		{
			super(props);

			this.state = {
				workflowId: null,
				taskId: null,
			};
		}

		componentDidMount()
		{
			super.componentDidMount();

			this.#loadInfo();
		}

		#loadInfo()
		{
			const userId = this.props.targetUserId || 0;

			BX.ajax.runAction(
				'bizprocmobile.Workflow.loadWorkflowInfo',
				{ data: { workflowId: this.props.workflowId, taskId: this.props.taskId, userId } },
			)
				.then((response) => {
					if (response.data.taskId > 0)
					{
						this.setState({ taskId: response.data.taskId });
					}

					this.setState({ workflowId: response.data.workflowId });
				})
				.catch(async (response) => {
					if (handleNetworkError(response.errors, this.props.parentLayout))
					{
						this.close();

						return;
					}

					if (Array.isArray(response.errors))
					{
						await ajaxPublicErrorHandler({ errors: response.errors });

						this.close();

						return;
					}

					console.error(response.errors);
				});
		}

		render()
		{
			if (this.state.taskId === null && this.state.workflowId === null)
			{
				return WorkflowDetailsSkeleton();
			}

			if (this.state.taskId > 0)
			{
				return new TaskDetails({
					uid: this.props.uid,
					parentLayout: this.props.parentLayout,
					layout: this.props.layout,
					taskId: this.state.taskId,
					workflowId: this.props.workflowId || null,
					targetUserId: this.props.targetUserId || null,
					readOnlyTimeline: this.props.readOnlyTimeline || false,
					showNotifications: this.props.showNotifications || false,
				});
			}

			return new WorkflowDetails({
				parentLayout: this.props.parentLayout,
				layout: this.props.layout,
				workflowId: this.state.workflowId,
			});
		}

		close()
		{
			if (this.props.layout)
			{
				this.props.layout.close();
			}
		}
	}

	module.exports = { WorkflowInfo };
});
