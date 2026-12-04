import { mascot, MINECRAFT_ZOOM } from './sprite';
import { drawGolem } from './minecraft';

export default mascot(drawGolem, { zoom: MINECRAFT_ZOOM, ownOverlays: true });
