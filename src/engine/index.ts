// Importing this file registers every built-in behaviour and module.
import './behaviors';
import './modules/aquarium';
import './modules/lavalamp';
import './modules/snowglobe';
import './modules/musicbox';
import './modules/lights';
import './modules/magicbox';
import './modules/paperworks';

export { Runtime } from './runtime';
export { listBehaviors, getBehavior } from './behaviors';
export type { ParamSpec, BehaviorDefinition } from './behaviors';
export { listModules, getModule } from './modules';
