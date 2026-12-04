import { mascot, MINECRAFT_ZOOM } from './sprite';
import { drawCreeper } from './minecraft';

export default mascot(drawCreeper, { zoom: MINECRAFT_ZOOM, ownOverlays: true });
