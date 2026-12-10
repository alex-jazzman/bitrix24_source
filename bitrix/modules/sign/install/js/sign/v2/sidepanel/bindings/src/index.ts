import { SidePanel } from 'main.sidepanel';

import { SidePanelBindings } from './side-panel-bindings';

new SidePanelBindings(SidePanel.Instance).register();

export { SidePanelBindings };
