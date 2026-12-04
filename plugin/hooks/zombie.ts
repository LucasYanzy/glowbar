import { mascot, MINECRAFT_ZOOM } from './sprite';
import { drawZombie } from './minecraft';

export default mascot(drawZombie, { zoom: MINECRAFT_ZOOM, ownOverlays: true });
