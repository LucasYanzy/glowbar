import { mascot } from './sprite';
import { drawGolem } from './minecraft';

export default mascot(drawGolem, { res: 2, ownOverlays: true });
