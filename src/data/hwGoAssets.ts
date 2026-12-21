import heroImg from '../assets/images/hw_go_hero_1797861280514.jpg';
import hutanImg from '../assets/images/hw_go_level_hutan_1797861278299.jpg';
import gunungImg from '../assets/images/hw_go_level_gunung_1797861279767.jpg';
import sungaiImg from '../assets/images/hw_go_level_sungai_1797861279847.jpg';
import pantaiImg from '../assets/images/hw_go_level_pantai_1797861280677.jpg';
import nusantaraImg from '../assets/images/hw_go_level_nusantara_1797861282794.jpg';
import { HwGoLevelKey } from '../types/hwGo';

export const HW_GO_HERO_IMAGE =
  '/assets/aistudio/Sunrise_Scouts_in_the_Mountain_Valley_614e7485.png';

export const HW_GO_LEVEL_IMAGES: Record<HwGoLevelKey, string> = {
  hutan: hutanImg,
  gunung: gunungImg,
  sungai: sungaiImg,
  pantai: pantaiImg,
  nusantara: nusantaraImg,
};

export function resolveHwGoLevelImage(key?: string, customUrl?: string): string {
  const cleanCustom = String(customUrl || '').trim();
  if (cleanCustom && (cleanCustom.startsWith('https://') || cleanCustom.startsWith('http://') || cleanCustom.startsWith('/'))) {
    return cleanCustom;
  }
  const normalized = String(key || '').trim().toLowerCase() as HwGoLevelKey;
  return HW_GO_LEVEL_IMAGES[normalized] || heroImg;
}
