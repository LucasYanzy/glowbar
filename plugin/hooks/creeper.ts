import { mascot } from './sprite';
import { drawCreeper } from './minecraft';

export default mascot(drawCreeper, { res: 2, ownOverlays: true });
