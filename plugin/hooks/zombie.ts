import { mascot } from './sprite';
import { drawZombie } from './minecraft';

export default mascot(drawZombie, { res: 2, ownOverlays: true });
