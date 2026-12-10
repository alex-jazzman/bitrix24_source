import { Loc } from 'main.core';
import { openEmbedSlider } from 'vibecodeconnector.embed';

import './cowork-admin.css';

const COWORK_ADMIN_VIEW = 'cowork-admin';
const COWORK_ADMIN_SLIDER_ID = `vibecodeconnector-embed-${COWORK_ADMIN_VIEW}`;

export const COWORK_ADMIN_ICON_CLASS = 'vibecodeconnector-cowork-admin-icon';

export function openCoworkAdmin(): boolean
{
	return openEmbedSlider({
		view: COWORK_ADMIN_VIEW,
		sliderId: COWORK_ADMIN_SLIDER_ID,
		title: Loc.getMessage('VIBECODECONNECTOR_COWORK_ADMIN_TITLE'),
		loadErrorMessage: Loc.getMessage('VIBECODECONNECTOR_COWORK_ADMIN_LOAD_ERROR'),
	});
}
