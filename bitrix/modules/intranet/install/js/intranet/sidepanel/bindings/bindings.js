/* eslint-disable */
(function() {

	const iframeMode = window !== window.top;
	const search = window.location.search;
	const sliderMode = search.indexOf("IFRAME=") !== -1 || search.indexOf("IFRAME%3D") !== -1;

	const CMR_SMART_INVOICE_TYPE_ID = 31;
	const CMR_QUOTE_TYPE_ID = 7;
	const CMR_SMART_DOCUMENT_TYPE_ID = 36;

	if (iframeMode && sliderMode)
	{
		return;
	}

	const siteDir = ('/' + (BX.message.SITE_DIR || '/')
		.replace(/[\\*+?.()|[\]{}]/g, '\\$&') + '/')
		.replace(/\/+/g, '/')
	;


	const invitationPath = `${(BX.message.SITE_DIR || '/').replace(/\/$/, '')}/mail/invitation/`;
	const escapeInvitationPattern = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const invitationCondition = new RegExp(
		`^(?:${escapeInvitationPattern(window.location.origin)})?${escapeInvitationPattern(invitationPath)}(?:[?#]|$)`
	);
	const invitationUuidPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

	this.mailLoader = BX.create("div", {
		props: {
			className: 'mail-loader-node'
		},
	});

	const detectCrmSliderWidth = function()
	{
		if (window.innerWidth < 1500)
		{
			return null; // default slider width
		}

		return 1500 + Math.floor((window.innerWidth - 1500) / 3);
	};

	const getQueryParams = function(url)
	{
		// Extract the query string part after '?'
		const queryStringMatch = url.match(/\?([^#]*)/);
		if (!queryStringMatch) return {};

		const queryString = queryStringMatch[1];
		const params = {};

		// Regex to match key=value pairs
		queryString.replace(/([^&=]+)=([^&]*)/g, (match, key, value) => {
			params[decodeURIComponent(key)] = decodeURIComponent(value);
			return '';
		});

		return params;
	}

	BX.SidePanel.Instance.bindAnchors({
		rules: [
			{
				condition: [
					/^(http|https):\/\/([^\/]+)\/knowledge/i,
					/^(http|https):\/\/([^\/]+)\/extranet\/knowledge/i
				],
				handler: function(event, link) {

					var sliderMode = link.anchor.href.indexOf('IFRAME=') !== -1 ||
									link.anchor.href.indexOf('IFRAME%3D') !== -1;

					if (!sliderMode)
					{
						event.preventDefault();
						BX.SidePanel.Instance.open(link.url, {cacheable: false, customLeftBoundary: 60});
					}
				},
				customLeftBoundary: 240
			},
			{
				condition: [
					'/company/personal/user/(\\d+)/tasks/effective/show/',
					'/company/personal/user/(\\d+)/tasks/effective/inprogress/'
				],
				loader: 'default-loader'
			},
			{
				condition: ['/company/personal/user/(\\d+)/tasks/import/'],
				loader: 'default-loader',
				options: {
					cacheable: false
				}
			},
			{
				condition: [
					new RegExp("/company/personal/user/(\\d+)/tasks/task/view/(\\d+)/\\?commentAction=([a-zA-Z]+)&deadline=([0-9]+)", "i"),
					new RegExp("/company/personal/user/(\\d+)/tasks/task/view/(\\d+)/\\?commentAction=([a-zA-Z]+)", "i"),

					new RegExp("/extranet/contacts/personal/user/(\\d+)/tasks/task/view/(\\d+)/\\?commentAction=([a-zA-Z]+)&deadline=([0-9]+)", "i"),
					new RegExp("/extranet/contacts/personal/user/(\\d+)/tasks/task/view/(\\d+)/\\?commentAction=([a-zA-Z]+)", "i"),
				],
				handler: function(event, link) {
					if (BX.Tasks.CommentActionController)
					{
						BX.Tasks.CommentActionController.processLink(link);
					}
					event.preventDefault();
				},
				forceAnchorBinding: true,
			},
			{
				condition: [
					'(?<url>/company/personal/user/(\\d+)/tasks/task/view/(?<taskId>\\d+)/\\?chatAction=(?<chatAction>[A-Za-z]+)(?:&entityId=(?<entityId>\\d+))?)',
					'(?<url>/workgroups/group/(\\d+)/tasks/task/view/(?<taskId>\\d+)/\\?chatAction=(?<chatAction>[A-Za-z]+)(?:&entityId=(?<entityId>\\d+))?)',
					'(?<url>/extranet/contacts/personal/user/(\\d+)/tasks/task/view/(?<taskId>\\d+)/\\?chatAction=(?<chatAction>[A-Za-z]+)(?:&entityId=(?<entityId>\\d+))?)',
				],
				handler: async function(event, link) {
					event.preventDefault();

					const { chatActionService } = await BX.Runtime.loadExtension('tasks.v2.lib.chat-action-service');

					if (chatActionService)
					{
						const coordinates = { x: event.pageX, y: event.pageY };

						chatActionService.process(link, { coordinates });
					}
				},
				forceAnchorBinding: true,
			},
			{
				condition: [
					'(?<url>/company/personal/user/(\\d+)/tasks/task/view/(?<taskId>\\d+)/)',
					'(?<url>/company/personal/user/(\\d+)/tasks/task/edit/(?<taskId>\\d+)/)',
					'(?<url>/workgroups/group/(?<groupId>\\d+)/tasks/task/view/(?<taskId>\\d+)/)',
					'(?<url>/workgroups/group/(?<groupId>\\d+)/tasks/task/edit/(?<taskId>\\d+)/)',
					'(?<url>/extranet/contacts/personal/user/(\\d+)/tasks/task/view/(?<taskId>\\d+)/)',
					'(?<url>/extranet/contacts/personal/user/(\\d+)/tasks/task/edit/(?<taskId>\\d+)/)',
				],
				minimizeOptions: (link) => {
					return {
						entityType: 'tasks:task',
						entityId: link.matches.groups.taskId,
						entityName: BX.message('INTRANET_BINDINGS_TASK'),
						url: link.matches.groups.url,
					};
				},
				stopParameters: [
					'PAGEN_(\\d+)',
				],
				options: (link) => {
					const queryParams = getQueryParams(link.url);
					const taskId = parseInt(link.matches.groups.taskId, 10);
					const groupId = parseInt(link.matches.groups.groupId, 10) || undefined;

					const tasksSettings = BX.Extension.getSettings('intranet.sidepanel.bindings').get('tasks');
					const isV2Form = tasksSettings.isV2Form || tasksSettings.allowedGroups.includes(groupId);
					if ((queryParams.OLD_FORM === 'Y' && tasksSettings.isOldFormEnabled) || !isV2Form)
					{
						return {
							label: {
								text: BX.message('INTRANET_BINDINGS_TASK'),
								bgColor: '#2FC6F6',
							},
							events: {
								onCloseComplete: function() {
									BX.Runtime.loadExtension('bitrix24.feedbackcollector').then(function(exports) {
										var feedbackCollectorClass = exports.FeedbackCollector;
										if (feedbackCollectorClass)
										{
											(new feedbackCollectorClass({feedbackId: 'tasksFeedbackSliderClose'})).run();
										}
									});
								},
							},
							printable: true,
							loader: 'intranet:task-detail',
						};
					}

					const url = link.matches.groups.url;
					const analytics = {
						context: queryParams.ta_sec,
						additionalContext: queryParams.ta_sub,
						element: queryParams.ta_el,
					};

					let card = null;

					return {
						customLeftBoundary: 0,
						cacheable: false,
						skeleton: '/bitrix/js/tasks/v2/application/task-card/src/skeleton-full.html?v=1',
						contentCallback: async (slider) => {
							const exports = await BX.Runtime.loadExtension('tasks.v2.application.task-full-card');

							card = new exports.TaskFullCard({ taskId, groupId, url, link, analytics });

							return card.mount(slider);
						},
						events: {
							onClose: (event) => card?.onClose?.(event),
							onCloseComplete: () => card?.onCloseComplete(),
						},
						allowChangeHistory: true,
						printable: true,
						copyLinkLabel: true,
						newWindowLabel: true,
						title: taskId > 0 ? null : BX.message('INTRANET_BINDINGS_TASK'),
					};
				},
				handler: async function(event, link) {
					event.preventDefault();

					const queryParams = getQueryParams(link.url);
					const hasTemplate = Number(queryParams.TEMPLATE) > 0 || Number(queryParams.FLOW_ID) > 0;

					if (!hasTemplate && queryParams.miniform)
					{
						const { TaskCard } = await BX.Runtime.loadExtension('tasks.v2.application.task-card');

						TaskCard.showCompactCard({
							analytics: {
								context: queryParams.ta_sec,
								additionalContext: queryParams.ta_sub,
								element: queryParams.ta_el,
							},
						});

						return;
					}

					if (link.anchor?.dataset.sliderMaximize)
					{
						BX.SidePanel.Instance.maximize(link.url, this.options);
					}
					else
					{
						BX.SidePanel.Instance.open(link.url, this.options);
					}
				},
			},
			{
				condition: [
					'(?<url>/company/personal/user/(\\d+)/tasks/templates/template/view/(?<templateId>\\d+)/)',
					'(?<url>/company/personal/user/(\\d+)/tasks/templates/template/edit/(?<templateId>\\d+)/)',
				],
				stopParameters: [
					'PAGEN_(\\d+)',
				],
				options: (link) => {
					const queryParams = getQueryParams(link.url);
					const templateId = parseInt(link.matches.groups.templateId, 10);

					const tasksSettings = BX.Extension.getSettings('intranet.sidepanel.bindings').get('tasks');
					if ((queryParams.OLD_FORM === 'Y' && tasksSettings.isOldFormEnabled) || !tasksSettings.isV2Form)
					{
						return {
							loader: 'intranet:task-detail',
							label: {
								text: BX.message('INTRANET_BINDINGS_TASK_TEMPLATE'),
								bgColor: "#2FC6F6",
							},
						};
					}

					const url = link.matches.groups.url;
					const analytics = {
						context: queryParams.ta_sec,
						additionalContext: queryParams.ta_sub,
						element: queryParams.ta_el,
					};

					let card = null;

					return {
						width: 800,
						cacheable: false,
						skeleton: '/bitrix/js/tasks/v2/application/task-card/src/skeleton-template.html?v=1',
						contentCallback: async (slider) => {
							const exports = await BX.Runtime.loadExtension('tasks.v2.application.task-full-card');

							card = new exports.TaskFullCard({ taskId: `template${templateId}`, url, link, analytics });

							return card.mount(slider);
						},
						events: {
							onClose: (event) => card?.onClose(event),
							onCloseComplete: () => card?.onCloseComplete(),
						},
						allowChangeHistory: true,
						copyLinkLabel: true,
						newWindowLabel: true,
						title: templateId > 0 ? null : BX.message('INTRANET_BINDINGS_TASK_TEMPLATE'),
					};
				},
				handler: async function(event, link) {
					event.preventDefault();

					if (link.anchor?.dataset.sliderMaximize)
					{
						BX.SidePanel.Instance.maximize(link.url, this.options);
					}
					else
					{
						BX.SidePanel.Instance.open(link.url, this.options);
					}
				},
			},
			{
				condition: [
					'/company/personal/user/\\d+/tasks/flow/\\?apply_filter=Y&ID_numsel=exact&ID_from=\\d+&editFormFlowId=(\\d+)',
				],
				handler: (event, link) => {
					top.BX.Runtime.loadExtension('tasks.flow.edit-form')
						.then((exports) => {
							const flowId = link.matches[1];
							const editForm = exports?.EditForm.createInstance({
								flowId,
							});
							editForm?.openInSlider();
						})
					;
					event.preventDefault();
				},
				options: {
					cacheable: false,
				},
			},
			{
				condition: [
					'/company/personal/user/\\d+/tasks/flow/\\?apply_filter=Y&ID_numsel=exact&ID_from=(\\d+)',
				],
				loader: 'default-loader',
				options: {
					cacheable: false,
				},
			},
			{
				condition: [
					'/company/personal/user/\\d+/tasks/\\?F_STATE=sVag',
					'/workgroups/group/\\d+/tasks/\\?F_STATE=sVag',
					'/extranet/contacts/personal/user/\\d+/tasks/\\?F_STATE=sVag'
				],
				handler: function(event) {
					const Messenger = BX.Reflection.getClass('BX.Messenger.Public')
					if (!Messenger)
					{
						return;
					}

					Messenger.openNavigationItem({ id: 'tasksTask' });

					event.preventDefault();
				},
			},
			{
				condition: ['/crm/button/edit/(\\d+)/'],
				loader: 'intranet:crm-button-view-loader'
			},
			{
				condition: ['/marketplace/einvoice/'],
				options: {
					width: 575,
					allowChangeHistory: false,
				},
			},
			{
				condition: [
					new RegExp("/marketplace\/view\/quick\/"),
				],
				options: {
					width: 500,
					allowChangeHistory: false,
					cacheable: false
				}
			},
			{
				condition: [
					new RegExp("/marketplace/configuration/import_"),
					new RegExp("/marketplace/configuration/export_"),
				],
				options: {
					width: 491,
					allowChangeHistory: false,
					cacheable: false,
					data: {
						rightBoundary: 0,
					},
				}
			},
			{
				condition: [
					new RegExp("/marketplace\/configuration/"),
					new RegExp("/marketplace\/booklet/"),
				],
				options: {
					width: 940,
					allowChangeHistory: false,
					cacheable: false
				}
			},
			{
				condition: [
					new RegExp("/marketplace\/placement/"),
					new RegExp("/marketplace\/view/"),
				],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					customLeftBoundary: 0
				}
			},
			{
				condition: [
					new RegExp("/marketplace\/installed/"),
				],
				options: {
					customLeftBoundary: 0,
					// not
					loader: "rest:marketplace2"
				}
			},
			{
				condition: [
					new RegExp("\\/marketplace\\/.*?((\\?|\\&)(tag|placement))"),
				],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					customLeftBoundary: 0,
					// not
					loader: "rest:marketplace1"
				}
			},
			{
				condition: [

					new RegExp("/marketplace\/($|\\?)"),
				],
				options: {
					cacheable: false,
					customLeftBoundary: 0,
					// not
					loader: "rest:marketplace1"
				}
			},
			{
				condition: [
					new RegExp("/marketplace\/"),
				],
				options: {
					customLeftBoundary: 0,
					// not
					loader: "rest:marketplace1"
				}
			},
			{
				condition: [
					new RegExp("/devops\/"),
				],
				options: {
					cacheable: false,
				}
			},
			{
				condition: BX.Extension.getSettings('intranet.sidepanel.bindings').get('mcpTokenManagementEnabled', false)
					? []
					: [new RegExp("/mcp/")],
				options: {
					cacheable: false,
				}
			},
			{
				condition: [
					new RegExp("/market/detail/")
				],
				options: {
					customLeftBoundary: 0,
					cacheable: false,
					loader: "market:detail",
					width: 1162,
				}
			},
			{
				condition: [
					new RegExp("/market/collection/page/[0-9]+/")
				],
				options: {
					cacheable: false,
					loader: "market:page",
					width: 900,
				}
			},
			{
				condition: [
					new RegExp("/market/reviews/")
				],
				options: {
					cacheable: false,
					width: 773,
				}
			},
			{
				condition: [
					new RegExp("/market/collection/"),
					new RegExp("/market/category/"),
					new RegExp("/market/favorites/"),
					new RegExp("/market/installed/"),
				],
				options: {
					cacheable: false,
					loader: "market:list",
					customLeftBoundary: 0,
				}
			},
			{
				condition: [
					new RegExp("\\/market\\/(\\?[\\w=&]+)*$"),
				],
				options: {
					cacheable: false,
					loader: "market:main",
					customLeftBoundary: 0,
				}
			},
			{
				condition: [
					/(FEATURE_PROMOTER)=([^&]+)/
				],
				handler: function(event, link)
				{
					const code = link.matches[2];

					if (BX.UI.FeaturePromotersRegistry && code)
					{
						BX.UI.FeaturePromotersRegistry.getPromoter({ code: code }).show();
					}

					event.preventDefault();
				},
			},
			{
				condition: [
					/(AI_UX_TRIGGER)=([^&]+)/,
				],
				handler: function(event, link)
				{
					const code = link.matches[2];
					if (code === 'box_agreement')
					{
						BX.Runtime.loadExtension('ai.copilot-agreement').then((exports) => {
							const CopilotAgreementClass = exports['CopilotAgreement'];
							if (CopilotAgreementClass)
							{
								const optionsCopilotAgreement = {
									moduleId: 'im',
									contextId: 'chat',
									events: {
										onAccept: () => {},
										onCancel: () => {},
									},
								};
								(new CopilotAgreementClass(optionsCopilotAgreement)).checkAgreement();
							}
						});

						event.preventDefault();
					}
				},
			},
			{
				condition: [
					/^(https|http):\/\/(.*)\/online\/call\/([.\-0-9a-zA-Z]+)/i,
					/^(https|http):\/\/(.*)\/video\/([.\-0-9a-zA-Z]+)/i
				],
				allowCrossDomain: true,
				handler: function(event, link)
				{
					if (!window.BXIM)
					{
						return;
					}

					if (typeof BXIM.openVideoconfByUrl !== "function")
					{
						return;
					}

					if (BXIM.openVideoconfByUrl(link.url))
					{
						event.preventDefault();
					}
				}
			},
			{
				condition: [
					/^(http|https):\/\/helpdesk\.bitrix24\.([a-zA-Z\.]{2,})\/open\/([a-zA-Z0-9_|]+)/i
				],
				allowCrossDomain: true,
				handler: function(event, link)
				{
					if (
						BX.desktop
						&& !BX.desktop.enableInVersion(60)
						&& Number(window.BXDesktopSystem?.GetProperty?.('versionParts')?.[3] ?? 0) < 60
					)
					{
						return true;
					}

					event.preventDefault();
					event.stopPropagation();

					var articleId = link.matches[3];
					if (articleId.substr(0,5).toLowerCase() === 'code_' )
					{
						var articleCode = articleId.slice(5);
						BX.Helper.show("redirect=detail&code="+articleCode);
					}
					else
					{
						BX.Helper.show("redirect=detail&HD_ID=" + articleId);
					}
				}
			},
			{
				condition: [ new RegExp("/shop/orders/details/[0-9]+/", "i") ],
				loader: "intranet:crm-entity-details-loader",
				options: {
					cacheable: false,
					label: {
						text: BX.message("INTRANET_BINDINGS_ORDER"),
					},
					width: detectCrmSliderWidth(),
				},
			},
			{
				condition: [
					new RegExp("/shop/documents/details/[0-9]+/", "i"),
					new RegExp("/shop/documents/details/sales_order/[0-9]+/", "i")
				],
				options: {
					loader: "intranet:crm-entity-details-loader",
					cacheable: false,
					customLeftBoundary: 0,
				},
			},
			{
				condition: [
					new RegExp("/terminal/details/[0-9]+/", "i"),
				],
				options: {
					allowChangeHistory: false,
					cacheable: false,
					width: 450,
				}
			},
			{
				condition: [
					new RegExp("/shop/settings/cat_store_document_edit.php", "i"),
				],
				options: {
					cacheable: false,
				}
			},
			{
				condition: [
					new RegExp("/shop/documents-catalog/(\\d+)/product/", "i")
				],
				options: {
					cacheable: false,
				}
			},
			{
				condition: [
					new RegExp("/shop/documents-catalog/product/(\\d+)/", "i")
				],
				options: {
					cacheable: false,
				}
			},
			{
				condition: [
					new RegExp("/shop/documents-catalog/section/(\\d+)/", "i")
				],
				options: {
					cacheable: false,
				}
			},
			{
				condition: [new RegExp('(?<url>/crm/lead/details/(?<id>\\d+)/)', 'i')],
				minimizeOptions: (link) => {
					return {
						entityType: 'crm:lead',
						entityId: link.matches.groups.id,
						entityName: BX.message('INTRANET_BINDINGS_LEAD'),
						url: link.matches.groups.url,
					};
				},
				loader: "intranet:crm-entity-details-loader",
				options: {
					cacheable: false,
					label: {
						text: BX.message("INTRANET_BINDINGS_LEAD"),
						bgColor: "#55D0E0",
					},
					width: detectCrmSliderWidth(),
				},
			},
			{
				condition: [new RegExp('(?<url>/crm/contact/details/(?<id>[0-9]+)/)', 'i')],
				minimizeOptions: (link) => {
					return {
						entityType: 'crm:contact',
						entityId: link.matches.groups.id,
						entityName: BX.message('INTRANET_BINDINGS_CONTACT'),
						url: link.matches.groups.url,
					};
				},
				loader: "intranet:crm-entity-details-loader",
				options: {
					cacheable: false,
					label: {
						text: BX.message("INTRANET_BINDINGS_CONTACT"),
						bgColor: "#7BD500",
					},
					width: detectCrmSliderWidth(),
				},
			},
			{
				condition: [new RegExp('(?<url>/crm/company/details/(?<id>[0-9]+)/)', 'i')],
				minimizeOptions: (link) => {
					return {
						entityType: 'crm:company',
						entityId: link.matches.groups.id,
						entityName: BX.message('INTRANET_BINDINGS_COMPANY'),
						url: link.matches.groups.url,
					};
				},
				loader: "intranet:crm-entity-details-loader",
				options: {
					cacheable: false,
					label: {
						bgColor: "#F7A700",
						text: BX.message("INTRANET_BINDINGS_COMPANY"),
					},
					width: detectCrmSliderWidth(),
				},
			},
			{
				condition: [new RegExp('(?<url>/crm/deal/details/(?<id>[0-9]+)/)', 'i')],
				minimizeOptions: (link) => {
					return {
						entityType: 'crm:deal',
						entityId: link.matches.groups.id,
						entityName: BX.message('INTRANET_BINDINGS_DEAL'),
						url: link.matches.groups.url,
					};
				},
				loader: "intranet:crm-entity-details-loader",
				options: {
					cacheable: false,
					label: {
						text: BX.message("INTRANET_BINDINGS_DEAL"),
						bgColor: "#9985DD",
					},
					events: {
						onCloseComplete: function() {
							BX.Runtime.loadExtension('bitrix24.feedbackcollector').then(function(exports) {
								var feedbackCollectorClass = exports["FeedbackCollector"];
								if (feedbackCollectorClass)
								{
									(new feedbackCollectorClass({feedbackId: 'crmFeedbackSliderClose'})).run();
								}
							});
						},
					},
					width: detectCrmSliderWidth(),
				},
			},
			{
				condition: [new RegExp(`(?<url>/crm/type/${CMR_SMART_INVOICE_TYPE_ID}/details/(?<id>[0-9]+)/)`, 'i')],
				minimizeOptions: (link) => {
					return {
						entityType: 'crm:smart-invoice',
						entityId: link.matches.groups.id,
						entityName: BX.message('INTRANET_BINDINGS_SMART_INVOICE'),
						url: link.matches.groups.url,
					};
				},
				loader: "intranet:crm-entity-details-loader",
				options: {
					cacheable: false,
					printable: true,
					label: {
						text: BX.message("INTRANET_BINDINGS_SMART_INVOICE"),
						bgColor: "#1E6EC2",
					},
					width: detectCrmSliderWidth(),
				},
			},
			{
				condition: [new RegExp(`(?<url>/crm/type/${CMR_QUOTE_TYPE_ID}/details/(?<id>[0-9]+/))`, 'i')],
				minimizeOptions: (link) => {
					return {
						entityType: 'crm:quote',
						entityId: link.matches.groups.id,
						entityName: BX.message('INTRANET_BINDINGS_QUOTE_MSGVER_1'),
						url: link.matches.groups.url,
					};
				},
				loader: "intranet:crm-entity-details-loader",
				options: {
					cacheable: false,
					printable: true,
					label: {
						text: BX.message("INTRANET_BINDINGS_QUOTE_MSGVER_1"),
						bgColor: "#00B4AC",
					},
					width: detectCrmSliderWidth(),
				},
			},
			{
				condition: [new RegExp(`(?<url>/crm/type/${CMR_SMART_DOCUMENT_TYPE_ID}/details/(?<id>[0-9]+)/)`, 'i')],
				minimizeOptions: (link) => {
					return {
						entityType: 'crm:smart-document',
						entityId: link.matches.groups.id,
						entityName: BX.message('INTRANET_BINDINGS_SMART_DOCUMENT_MSGVER_1'),
						url: link.matches.groups.url,
					};
				},
				loader: "intranet:crm-entity-details-loader",
				options: {
					cacheable: false,
					label: {
						text: BX.message("INTRANET_BINDINGS_SMART_DOCUMENT_MSGVER_1"),
						bgColor: "#C48300",
					},
					width: detectCrmSliderWidth(),
				},
			},
			{
				condition: [new RegExp('(?<url>^/.*/type/(?<type>[0-9]+)/details/(?<id>[0-9]+)/)', 'i')],
				loader: "intranet:crm-entity-details-loader",
				minimizeOptions: (link) => {
					return {
						entityType: 'crm:smart-process',
						entityId: `${link.matches.groups.type}:${link.matches.groups.id}`,
						url: link.matches.groups.url,
					};
				},
				options: {
					cacheable: false,
					printable: true,
					width: detectCrmSliderWidth(),
				},
			},
			{
				condition: [new RegExp('(?<url>/crm/(company|contact)/requisite/([0-9]+)/)', 'i')],
				options: {
					cacheable: false,
					width: 950,
				},
			},
			{
				condition: [new RegExp('/crm/activity/details/([0-9]+)/', 'i')],
				options: {
					cacheable: false,
					width: 1080,
				},
			},
			{
				condition: [
					/^\/bitrix\/components\/bitrix\/biconnector.externalconnection\/slider.php\?sourceId=\d+/,
				],
				options: {
					cacheable: false,
					customLeftBoundary: 0,
					width: 564,
				},
			},
			{
				condition: [
					new RegExp("/report/analytics"),
					new RegExp("/report/analytics/\\?analyticBoardKey=(\\w+)"),
					new RegExp("/report/telephony"),
					new RegExp("/report/telephony/\\?analyticBoardKey=(\\w+)")
				],
				options: {
					cacheable: false,
					customLeftBoundary: 0,
					loader: "report:analytics"
				}
			},
			{
				condition: [
					new RegExp("/bi/settings/permissions/"),
				],
				options: {
					cacheable: false,
					customLeftBoundary: 0,
				}
			},
			{
				condition: [
					new RegExp("/hr/structure"),
				],
				options: {
					cacheable: false,
					customLeftBoundary: 0,
				}
			},
			{
				condition: [ new RegExp("/bitrix/tools/disk/focus.php\\?.*(inSidePanel).*action=(openFileDetail)", "i") ]
			},
			{
				condition: [
					new RegExp(`(?<url>${siteDir}company/personal/user/(?<userId>[0-9]+)/)($|\\?)`, 'i'),
					new RegExp(`(?<url>${siteDir}contacts/personal/user/(?<userId>[0-9]+)/)($|\\?)`, 'i'),
					new RegExp(`(?<url>/company/personal/user/(?<userId>[0-9]+)/)($|\\?)`, 'i'),
					new RegExp(`(?<url>/contacts/personal/user/(?<userId>[0-9]+)/)($|\\?)`, 'i'),
				],
				handler: function(event, link) {
					const intent = BX.Timeman?.resolveManualDayReport?.(
						link.url,
						document.location.origin,
						BX.message('USER_ID'),
					);
					if (intent)
					{
						if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
						{
							return;
						}
						event.preventDefault();
						intent.open({
							initiator: link.anchor,
							bindElement: document.querySelector('[data-id="bx-avatar-widget"]'),
						}).catch((error) => console.error(error));
						return;
					}

					event.preventDefault();
					if (event.target && BX.Dom.attr(event.target, 'data-slider-maximize') !== null)
					{
						BX.SidePanel.Instance.maximize(link.url, this.options);
					}
					else
					{
						BX.SidePanel.Instance.open(link.url, this.options);
					}
				},
				minimizeOptions: (link) => {
					return {
						entityType: 'socialnetwork:user',
						entityName: BX.message('INTRANET_BINDINGS_EMPLOYEE'),
						entityId: link.matches.groups.userId,
						url: link.matches.groups.url,
					};
				},
				options: {
					contentClassName: "bitrix24-profile-slider-content",
					loader: "intranet:slider-profile",
					width: 1100
				}
			},
			{
				condition: [
					new RegExp(siteDir + "timeman/worktime/records/[0-9]+/report/($|\\?)", "i")
				],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					width: 800
				}
			},
			{
				condition: [
					new RegExp(siteDir + "company/personal/user/[0-9]+/edit/($|\\?)", "i"),
					new RegExp(siteDir + "contacts/personal/user/[0-9]+/edit/($|\\?)", "i"),
					new RegExp("/company/personal/user/[0-9]+/edit/($|\\?)", "i"),
					new RegExp("/contacts/personal/user/[0-9]+/edit/($|\\?)", "i"),
				],
				handler: function(event, link)
				{
					event.preventDefault();
					var newLink = link.url.replace("\/edit", "");

					BX.SidePanel.Instance.open(
						newLink,
						{
							cacheable: false,
							allowChangeHistory: false,
							contentClassName: "bitrix24-profile-slider-content",
							loader: "intranet:slider-profile",
							width: 1100
						}
					);
				}
			},
			{
				condition: [ new RegExp("/saleshub/orders/order/\\?.*") ],
				loader: "intranet:crm-entity-details-loader"
			},
			{
				condition: [invitationCondition],
				validate: function(link)
				{
					const url = new URL(link.url, window.location.href);

					return url.origin === window.location.origin && url.pathname === invitationPath;
				},
				handler: function(event, link)
				{
					event.preventDefault();
					const mailboxId = new URL(link.url, window.location.href).searchParams.get('mailboxId') || '';
					BX.Runtime.loadExtension('mail.invitation').then(({ Invitation }) => {
						Invitation.open(invitationUuidPattern.test(mailboxId) ? mailboxId : '');
					});

					return false;
				},
			},
			{
				condition: [
					'^' + siteDir + 'mail/config/(new|edit)',
				],
				options: {
					width: 760,
					cacheable: false
				}
			},
			{
				condition: [
					'^' + siteDir + 'mail/message/new'
				],
				options: {
					width: 1080,
					loader: 'intranet:create-mail-loader'
				}
			},
			{
				condition: [
					new RegExp(`(?<url>${siteDir}mail/message/(?<id>\\d+))`),
				],
				minimizeOptions: (link) => {
					return {
						entityType: 'mail:message',
						entityId: link.matches.groups.id,
						entityName: BX.message('INTRANET_BINDINGS_MAIL_MESSAGE'),
						url: link.matches.groups.url,
					};
				},
				options: {
					width: 1080,
					loader: 'intranet:view-mail-loader'
				}
			},
			{
				condition: [
					'^' + siteDir + 'mail/config/dirs'
				],
				options: {
					width: 640
				}
			},
			{
				condition: [
					'^' + siteDir + 'mail/message'
				],
				options: {
					width: 1080
				}
			},
			{
				condition: [
					'^' + siteDir + 'mail/config',
				],
				options: {
					width: 820,
				},
			},
			{
				condition: [
					'^' + siteDir + 'mail/(blacklist|signature|addressbook)'
				],
				options: {
					width: 1080,
					cacheable: false
				}
			},
			{
				condition: [
					'^' + siteDir + 'mail(\/|$)',
				],
				options: {
					//loading animation is assigned to this class
					contentClassName: "mail-loader-modifier",
					//replacing the standard loader with an empty element
					loader: this.mailLoader,
					cacheable: false,
					customLeftBoundary: 0,
				}
			},
			{
				condition: ['/company/personal/user/(\\d+)/social_services/$'],
				options: {
					width: 1100
				}
			},
			{
				condition: [
					new RegExp(siteDir + 'workgroups\\/group\\/([0-9]+)\\/calendar\\/slots'),
					new RegExp(siteDir + 'extranet\\/workgroups\\/group\\/([0-9]+)\\/calendar\\/slots'),
				],
				handler: function(event, link)
				{
					const groupId = parseInt(link.matches[1], 10);
					if (!groupId)
					{
						return;
					}

					event.preventDefault();

					BX.Runtime.loadExtension('calendar.sharing.interface')
						.then(({ GroupSharingController }) => {
							if (!GroupSharingController)
							{
								return;
							}

							GroupSharingController
								.getGroupSharing(groupId, event.target)
								.then((groupSharing) => groupSharing.openDialog())
								.catch((errors) => console.error(errors))
							;
						});
				},
				forceAnchorBinding: true,
			},
			{
				condition: [
					new RegExp('\\/workgroups\\/group\\/([0-9]+)\\/calendar\\/\\?EVENT_ID=([^&]+)(?:&EVENT_DATE=([^&]+))?', 'i'),
				],
				handler: function(event, link)
				{
					if (BX.Calendar && BX.Calendar.SliderLoader)
					{
						const slider = new BX.Calendar.SliderLoader(link.matches[2], {
							entryDateFrom: BX.parseDate(link.matches[3]),
							link: link.url,
							type: 'group',
							ownerId: link.matches[1],
						});
						slider.show();
						event.preventDefault();
					}
				},
			},
			{
				condition: [
					new RegExp('\\/company\\/personal\\/user\\/[0-9]+\\/calendar\\/\\?EVENT_ID=([^&]+)(?:&EVENT_DATE=([^&]+))?', 'i'),
					new RegExp('\\/contacts\\/personal\\/user\\/[0-9]+\\/calendar\\/\\?EVENT_ID=([^&]+)(?:&EVENT_DATE=([^&]+))?', 'i'),
					new RegExp('\\/calendar\\/\\?EVENT_ID=([^&]+)(?:&EVENT_DATE=([^&]+))?', 'i'),
				],
				handler: function(event, link)
				{
					if (BX.Calendar && BX.Calendar.SliderLoader)
					{
						const slider = new BX.Calendar.SliderLoader(link.matches[1], {
							entryDateFrom: BX.parseDate(link.matches[2]),
							link: link.url,
						});
						slider.show();
						event.preventDefault();
					}
				},
			},
			{
				condition: [
					new RegExp('\\/calendar\\/ics\\/\\?EVENT_ID=([^&]+)(?:&EVENT_DATE=([^&]+))?', 'i'),
				],
				handler: function(event, link)
				{
					const eventId = Number(link.matches[1]);
					if (!eventId)
					{
						return;
					}
					event.preventDefault();
					BX.Runtime.loadExtension('calendar.util').then(() =>
						BX.Calendar.Util.downloadIcsFileByEventId(eventId)
					);
				},
				forceAnchorBinding: true,
			},
			{
				condition: [
					new RegExp('\\/workgroups\\/group\\/[0-9]+\\/calendar\\/', 'i'),
				],
				options: {
					cacheable: false,
					customLeftBoundary: 0,
				},
			},
			{
				condition: [
					/\/workgroups\/group\/\d+\/general\/(?:\?|$)/i,
				],
				validate: (link) => link.anchor?.dataset.sliderBind === 'Y',
				options: {
					cacheable: false,
					customLeftBoundary: 0,
				},
			},
			{
				condition: [
					/\/workgroups\/group\/\d+\/disk\/path\/(?:\?|$)/i,
				],
				validate: (link) => !link.anchor || link.anchor.dataset.sliderBind === 'Y',
				options: (link) => (link?.anchor?.dataset?.sliderBind === 'Y'
					? {
						loader: 'intranet:disk',
						cacheable: false,
						customLeftBoundary: 0,
						newWindowLabel: true,
						copyLinkLabel: true,
					}
					: {}),
			},
			{
				condition: ['/configs/userfield_list.php'],
				options: {
					cacheable: false,
					allowChangeHistory: false,
				}
			},
			{
				condition: ['/configs/userfield.php'],
				options: {
					width: 900,
					cacheable: false,
					allowChangeHistory: false,
				}
			},
			{
				condition: [
					"/shop/catalog/(\\d+)/product/(\\d+)/store_amount/",
					"/crm/catalog/(\\d+)/product/(\\d+)/store_amount/"
				],
				options: {
					cacheable: false,
					label: {
						text: BX.message('INTRANET_BINDINGS_PRODUCT_STORE_AMOUNT')
					}
				}
			},
			{
				condition: [
					"/shop/catalog/(\\d+)/product/(\\d+)/variation/(\\d+)/",
					"/crm/catalog/(\\d+)/product/(\\d+)/variation/(\\d+)/"
				],
				options: {
					cacheable: false,
					label: {
						text: BX.message('INTRANET_BINDINGS_VARIATION')
					}
				}
			},
			{
				condition: [
					"/shop/catalog/(\\d+)/product/(\\d+)/",
					"/crm/catalog/(\\d+)/product/(\\d+)/"
				],
				options: {
					cacheable: false,
					label: {
						text: BX.message('INTRANET_BINDINGS_PRODUCT')
					}
				}
			},
			{
				condition: [
					"/shop/import/instagram/edit/"
				],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					width: 700
				}
			},
			{
				condition: [
					"/shop/import/instagram/feedback/"
				],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					width: 580
				}
			},
			{
				condition: [
					"/shop/import/instagram/"
				],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					width: 1028
				}
			},
			{
				condition: [
					'/bitrix/templates/bitrix24/components/bitrix/security.user.recovery.codes/push/print.php',
				],
				options: {
					width: 600,
					cacheable: false,
					allowChangeHistory: false,
					title: BX.message('INTRANET_BINDINGS_RECOVERY_CODES'),
				},
			},
			{
				condition: [
					"/bitrix/services/main/ajax.php\\?action=disk.controller.documentservice.goToPreview"
				],
				options: {
					cacheable: false,
					width: '100%',
					customLeftBoundary: 30,
					allowChangeHistory: false,
					data: {
						documentEditor: true
					}
				}
			},
			{
				condition: [ new RegExp("/shop/orders/payment/details/[0-9]+/", "i") ],
				loader: "intranet:crm-entity-details-loader",
				options: {
					cacheable: false,
					label: {
						text: BX.message("INTRANET_BINDINGS_PAYMENT"),
					},
					width: detectCrmSliderWidth(),
				},
			},
			{
				condition: [ new RegExp("/shop/orders/shipment/details/[0-9]+/", "i") ],
				loader: "intranet:crm-entity-details-loader",
				options: {
					cacheable: false,
					label: {
						text: BX.message("INTRANET_BINDINGS_SHIPMENT"),
					},
					width: detectCrmSliderWidth(),
				},
			},
			{
				condition: [/\/contact_center\/lines_edit\/\?(.+)SIDE=Y/i,],
				// loader: "/bitrix/components/bitrix/imopenlines.lines.edit/templates/.default/images/imopenlines-view.svg",
				loader: "intranet:imopenlines-view",
				options: {
					width: 996,
					allowChangeHistory: false,
					cacheable: false
				}
			},
			{
				condition: [ new RegExp("/telephony/edit.php\\?ID=[0-9]+") ],
				options: {
					cacheable: false,
					allowChangeHistory: false
				}
			},
			{
				condition: [/^(?:https?:\/\/[^/?#]+)?\/settings\/license_scanner\.php(?:[?#].*)?$/i],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					width: 1195,
				},
			},
			{
				condition: ['/settings/license_all.php'],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					width: 1800,
					customRightBoundary: 0,
				},
			},
			{
				condition: ['/settings/license.php'],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					width: 765,
					customRightBoundary: 0,
					events: {
						onOpen: function(event) {
							event.getSlider().getFocusTrap().setLooped(true);
						},
					},
				},
				handler: function(event, link) {
					if (link.url.indexOf('TARIFF_WIDGET=Y') !== -1)
					{
						event.preventDefault();

						var isMenu = link.anchor && link.anchor.closest('[data-id="menu_tariff"]');
						BX.Event.EventEmitter.emit(
							'BX.Intranet.LicenseButton:showWidget',
							new BX.Event.BaseEvent({
								data: {
									c_section: isMenu ? 'left_menu' : 'search',
								},
							})
						);

						return;
					}

					event.preventDefault();
					BX.SidePanel.Instance.open(link.url, this.options);
				},
			},
			{
				condition: ['/settings/license_limit.php'],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					width: 765,
					customRightBoundary: 0,
				},
			},
			{
				condition: ['/settings/order/make.php'],
				options: {
					cacheable: false,
					allowChangeHistory: true,
					width: 1586,
					customRightBoundary: 0,
				},
			},
			{
				condition: ['/settings/order/'],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					customRightBoundary: 0,
				},
			},
			{
				condition: ['/settings/support.php'],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					customRightBoundary: 0,
				},
			},
			{
				condition: ['/settings/integrator.php'],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					customRightBoundary: 0,
				},
			},
			{
				condition: [
					new RegExp("/settings/configs/\\?analyticContext=[a-z]+", 'i'),
					'/settings/configs/index.php',
					new RegExp("/settings/configs/\\?page=[a-z]+", 'i'),
					new RegExp("/configs/\\?analyticContext=[a-z]+", 'i'),
					'/configs/index.php',
					new RegExp("/configs/\\?page=[a-z]+", 'i'),
				],
				options: {
					loader: 'intranet:slider-settings',
					width: 1034
				}
			},
			{
				condition: [
					new RegExp('/sign/link/member/(\\d+)/', 'i'),
				],
				options: {
					cacheable: false,
					allowChangeHistory: false,
					width: 900,
				},
				handler(event, link)
				{
					BX.SidePanel.Instance.open('sign:stub:sign-link', {
						width: 900,
						cacheable: false,
						allowCrossOrigin: true,
						allowCrossDomain: true,
						allowChangeHistory: false,
						newWindowUrl: link.url,
						copyLinkLabel: true,
						newWindowLabel: true,
						loader: '/bitrix/js/intranet/sidepanel/bindings/images/sign_mask.svg',
						label: {
							text: BX.message('INTRANET_BINDINGS_SMART_DOCUMENT_MSGVER_1'),
							bgColor: '#C48300',
						},
						async contentCallback(slider) {
							return BX.Runtime.loadExtension('sign.v2.b2e.sign-link').then((exports) => {
								return (new exports.SignLink({ memberId: link.matches[1], slider }))
									.render()
									;
							});
						},
					});

					event.preventDefault();
				},
			},
			{
				condition: [ new RegExp("/company/personal/user/[0-9]+/common_security/\\?page=auth") ],
				options: {
					width: 1100,
				}
			},
			{
				condition: [ new RegExp("/check-in/statistics/") ],
				options: {
					cacheable: false,
					allowChangeHistory: false,
				},
				handler: function(event, link)
				{
					event.preventDefault();
					BX.Runtime.loadExtension('stafftrack.user-statistics-link').then((exports) => {
						const userStatisticsLink = exports.UserStatisticsLink;
						if (userStatisticsLink)
						{
							return (new userStatisticsLink()).show();
						}
					})
				},
			},
			{
				condition: [
					new RegExp('^' + siteDir + 'stafftrack/check-in/', 'i'),
				],
				options: {
					cacheable: false,
					allowChangeHistory: false,
				},
			},
			{
				condition: [
					/^\/bitrix\/components\/bitrix\/sign.document.list\/slider.php\?type=document&entity_id=\d+&apply_filter=Y/,
				],
				options: {
					cacheable: false,
					width: 900,
					allowChangeHistory: false,
				},
				handler(event, link)
				{
					BX.SidePanel.Instance.open(link.url);
					event.stopPropagation();
					event.preventDefault();
				},
			},
			{
				condition: [
					new RegExp(siteDir + "call/[0-9]+/($|\\?)", "i"),
					new RegExp("/call/($|\\?)", "i"),
					new RegExp("/call/detail/[0-9]+", "i"),
					new RegExp("/extranet/call/detail/[0-9]+", "i"),
				],
				options: {
					width: 1100,
					copyLinkLabel: true,
				},
				handler: function(event, link)
				{
					BX.SidePanel.Instance.open(
						link.url,
						{
							cacheable: false,
							allowChangeHistory: false,
							//contentClassName: "bitrix24-profile-slider-content",
							loader: 'default-loader',
							width: 1100,
							copyLinkLabel: true,
						}
					);
					event.stopPropagation();
					event.preventDefault();
				}
			},
			{
				condition: ['/booking/detail/(\\d+)/'],
				options: {
					cacheable: false,
					width: 450,
					allowChangeHistory: false,
				},
				handler(event, link)
				{
					BX.SidePanel.Instance.open(link.url);
					event.stopPropagation();
					event.preventDefault();
				},
			},
			{
				condition: [ new RegExp("/bitrix/components/bitrix/voting\.attached\.result/slider\.php", "i") ],
				options: {
					cacheable: false,
					width: 480,
				},
			},
			{
				condition: [ '/vote-result/' ],
				options: {
					cacheable: false,
					width: 480,
					copyLinkLabel: true,
				},
			},
			{
				condition: [
					new RegExp('(?<url>/bitrix/components/bitrix/bizproc.workflow.timeline.slider/index.php\\?workflowId=(?<workflowId>[a-z0-9.]+))', 'i')
				],
				options: {
					width: 950,
					allowChangeHistory: false,
					cacheable: false,
					loader: '/bitrix/js/bizproc/workflow/timeline/img/skeleton.svg',
					printable: true,
				},
				minimizeOptions: (link) => {
					return {
						entityType: 'bizproc:timeline',
						entityId: link.matches.groups.workflowId.replace('.', '_'),
						entityName: BX.message('INTRANET_BINDINGS_PROTOCOL'),
						url: link.matches.groups.url,
					};
				},
			},
			{
				condition: [new RegExp('(?<url>/company/personal/bizproc/(?<id>[a-z0-9.]+)/)', 'i')],
				minimizeOptions: (link) => {
					return {
						entityType: 'bizproc:info',
						entityId: link.matches.groups.id.replace('.', '_'),
						entityName: BX.message('INTRANET_BINDINGS_ASSIGNMENT'),
						url: link.matches.groups.url,
					};
				},
				loader: 'bizproc:workflow-info',
				options: {
					width: detectCrmSliderWidth(),
					cacheable: false,
				},
			},
			{
				condition: ['/task/comments/(\\d+)/'],
				options: {
					cacheable: true,
					width: 800,
					allowChangeHistory: false,
				},
			},
			{
				condition: [
					new RegExp('/performan/profile/(\\d+)/'),
				],
				loader: 'default-loader',
				handler(event, link)
				{
					event.preventDefault();

					const userId = link.matches[1];

					BX.Runtime.loadExtension('performan.application.user-profile')
						.then(function() {
							(new BX.Performan.Application.UserProfile({ userId })).show();
						});
				},
			},
			{
				condition: [
					new RegExp(
						'^(?:https?://[^/]+)?/performan/perf-review/'
						+ '(?:peer-approval|peer-reviews|history|calibration-session|campaign-history)/',
						'i',
					),
				],
				loader: 'default-loader',
				handler(event, link)
				{
					event.preventDefault();

					const openAsPage = function() {
						window.location.assign(link.url);
					};

					BX.Runtime.loadExtension('performan.lib.review-link')
						.then(function() {
							const reviewLink = BX.Performan?.Lib?.ReviewLink;
							if (!reviewLink || reviewLink.openUrl(link.url) === false)
							{
								openAsPage();
							}
						})
						.catch(openAsPage);
				},
			},
			{
				condition: [
					new RegExp('/performan/perf-review/(\\d+)/'),
				],
				loader: 'default-loader',
				handler(event, link)
				{
					event.preventDefault();

					const userId = link.matches[1];

					BX.Runtime.loadExtension('performan.application.user-profile')
						.then(function() {
							(new BX.Performan.Application.UserProfile({ userId })).show();
						});
				},
			},
			{
				condition: [
					new RegExp('/performan/campaign/(\\d+)/delegate/(\\d+)/'),
				],
				loader: 'default-loader',
				handler(event, link)
				{
					event.preventDefault();

					const campaignId = link.matches[1];
					const managerId = link.matches[2];

					BX.Runtime.loadExtension('performan.application.perf-review.campaign-deputy')
						.then(function() {
							(new BX.Performan.Application.PerfReview.CampaignDeputy({campaignId, managerId})).show();
						});
				},
			},
			{
				condition: [
					new RegExp(
						'^(?:https?://[^/]+)?/performan/campaign/\\d+(?:/section/\\w+)?/?(?:[?#].*)?$',
						'i',
					),
				],
				loader: 'default-loader',
				handler(event, link)
				{
					event.preventDefault();

					const url = new URL(link.url, window.location.origin);
					const match = url.pathname.match(/^\/performan\/campaign\/(\d+)(?:\/section\/(\w+))?\/?$/i);
					const campaignId = match ? parseInt(match[1], 10) : 0;
					if (!campaignId)
					{
						return;
					}

					const params = {
						campaignId,
						section: match[2] || 'members',
					};

					const calibrationSessionId = parseInt(url.searchParams.get('calibrationSessionId'), 10);
					if (calibrationSessionId > 0)
					{
						params.calibrationSessionId = calibrationSessionId;
					}

					const tab = url.searchParams.get('tab');
					if (tab)
					{
						params.tab = tab;
					}

					BX.Runtime.loadExtension('performan.application.perf-review.campaign')
						.then(function() {
							(new BX.Performan.Application.PerfReview.Campaign(params)).show();
						});
				},
			},
			{
				condition: [
					new RegExp('^(?:https?://[^/]+)?/performan/campaign/relation/(\\d+)/edit/?(?:[?#].*)?$', 'i'),
				],
				loader: 'default-loader',
				handler(event, link)
				{
					event.preventDefault();

					const url = new URL(link.url, window.location.origin);
					const match = url.pathname.match(/\/performan\/campaign\/relation\/(\d+)\/edit\/?$/i);
					const relationId = match ? parseInt(match[1], 10) : 0;
					if (!relationId)
					{
						return;
					}

					const options = {
						relationId,
						mode: 'fill',
					};

					const tab = url.searchParams.get('tab');
					if (tab)
					{
						options.tab = tab;
					}

					BX.Runtime.loadExtension('performan.application.answer-card')
						.then(function() {
							BX.Performan.Application.AnswerCard.showInstance(options);
						});
				},
			},
			{
				condition: [
					new RegExp('^(?:https?://[^/]+)?/performan/perf-review/relation/(\\d+)/?(?:[?#].*)?$', 'i'),
				],
				loader: 'default-loader',
				handler(event, link)
				{
					event.preventDefault();

					const url = new URL(link.url, window.location.origin);
					const match = url.pathname.match(/\/performan\/perf-review\/relation\/(\d+)\/?$/i);
					const relationId = match ? parseInt(match[1], 10) : 0;
					if (!relationId)
					{
						return;
					}

					const options = {
						relationId,
						mode: 'view',
					};

					const tab = url.searchParams.get('tab');
					if (tab)
					{
						options.tab = tab;
					}

					BX.Runtime.loadExtension('performan.application.answer-card')
						.then(function() {
							BX.Performan.Application.AnswerCard.showInstance(options);
						});
				},
			},
			{
				condition: [
					new RegExp('/performan/perf-review/relation/share/[^/]+/?$', 'i'),
				],
				loader: 'default-loader',
				handler(event, link)
				{
					event.preventDefault();

					const url = link.url || '';
					const segments = url.split('?')[0].split('/');
					const shareToken = segments.pop() || segments.pop();
					if (!shareToken)
					{
						return;
					}

					BX.ajax.runAction('performan.CampaignStageRelationShare.get', {
						data: {
							token: shareToken,
						},
					}).then(function(response) {
						if (response.errors && response.errors.length > 0)
						{
							console.error('Failed to get share relation:', response.errors);
							return;
						}

						const relationId = response.data?.relationId;
						if (!relationId)
						{
							console.error('Relation ID not found in share response');
							return;
						}

						BX.Runtime.loadExtension('performan.application.answer-card')
							.then(function() {
								BX.Performan.Application.AnswerCard.showInstance({
									relationId: relationId,
									mode: 'view',
									hash: shareToken,
								});
							});
					}).catch(function(error) {
						console.error('Failed to get share relation:', error);
					});
				},
			},
		]
	});
})();
