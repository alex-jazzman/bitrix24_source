import { Type, Dom } from 'main.core';
import { Alert } from 'ui.alerts';

export class AlertManager
{
	constructor(
		params: {
			errorContainerId: string,
		}
	)
	{
		if (!Type.isStringFilled(params.errorContainerId))
		{
			return;
		}

		this.globalErrorContainer = document.getElementById(params.errorContainerId);

		this.nodeAlerts = new Map();
	}

	showAlert(text, targetNode)
	{
		if (Type.isDomNode(targetNode))
		{
			targetNode.classList.add('ui-ctl-danger');
		}
		else
		{
			targetNode = this.globalErrorContainer;
		}


		const textAlert = new Alert({
			text,
			color: Alert.Color.DANGER,
			animate: true,
		});
		const alertContainer = textAlert.getContainer();

		this.nodeAlerts.set(targetNode, textAlert);

		setTimeout(() => {
			if (this.nodeAlerts.get(targetNode) !== textAlert)
			{
				return;
			}

			Dom.insertAfter(alertContainer, targetNode);

			window.scrollTo({
				top: Dom.getPosition(targetNode).top,
				behavior: 'smooth',
			});
		}, 500);

		return textAlert;
	}

	updateAlert(alert, text)
	{
		this.nodeAlerts.forEach((textAlert, targetNode) => {
			if (textAlert !== alert)
			{
				return;
			}

			if (Type.isStringFilled(text))
			{
				textAlert.setText(text);

				return;
			}

			Dom.remove(textAlert.getContainer());
			Dom.removeClass(targetNode, 'ui-ctl-danger');
			this.nodeAlerts.delete(targetNode);
		});
	}

	hideAllAlerts()
	{
		this.nodeAlerts.forEach((textAlert, targetNode) => {
			textAlert.hide();

			if (Type.isDomNode(targetNode))
			{
				targetNode.classList.remove('ui-ctl-danger');
			}
		});

		this.nodeAlerts.clear();
	}
}
