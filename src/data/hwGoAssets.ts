import heroImg from '../assets/images/hw_go_hero_1797861280514.jpg';
import hutanImg from '../assets/images/hw_go_level_hutan_1797861278299.jpg';
import gunungImg from '../assets/images/hw_go_level_gunung_1797861279767.jpg';
import sungaiImg from '../assets/images/hw_go_level_sungai_1797861279847.jpg';
import pantaiImg from '../assets/images/hw_go_level_pantai_1797861280677.jpg';
import nusantaraImg from '../assets/images/hw_go_level_nusantara_1797861282794.jpg';
import sceneCampSetupImg from '../assets/images/hw_go_scene_camp_setup_1797898585698.jpg';
import sceneRainStormImg from '../assets/images/hw_go_scene_rain_storm_1797898586269.jpg';
import sceneNavigationTrailImg from '../assets/images/hw_go_scene_navigation_trail_1797898587070.jpg';
import sceneMountainColdImg from '../assets/images/hw_go_scene_mountain_cold_1797898587246.jpg';
import sceneRiverHazardImg from '../assets/images/hw_go_scene_river_hazard_1797898589450.jpg';
import sceneEmergencyFirstAidImg from '../assets/images/hw_go_scene_emergency_firstaid_1797898588386.jpg';
import { HwGoLevelKey, HwGoScenario } from '../types/hwGo';

export const HW_GO_HERO_IMAGE =
  '/assets/aistudio/Sunrise_Scouts_in_the_Mountain_Valley_614e7485.png';

export const HW_GO_LEVEL_IMAGES: Record<HwGoLevelKey, string> = {
  hutan: hutanImg,
  gunung: gunungImg,
  sungai: sungaiImg,
  pantai: pantaiImg,
  nusantara: nusantaraImg,
};

export const HW_GO_SCENE_IMAGES = {
  campSetup: sceneCampSetupImg,
  rainStorm: sceneRainStormImg,
  navigationTrail: sceneNavigationTrailImg,
  mountainCold: sceneMountainColdImg,
  riverHazard: sceneRiverHazardImg,
  emergencyFirstAid: sceneEmergencyFirstAidImg,
  sunriseVictory: HW_GO_HERO_IMAGE,
} as const;

const SCENARIO_IMAGE_MAP: Record<string, string> = {
  // Level 1: Hutan Tropis
  scn_h1_tenda: sceneCampSetupImg,
  scn_h2_hujan: sceneRainStormImg,
  scn_h3_air: sungaiImg,
  scn_h4_jalur: sceneNavigationTrailImg,
  // Level 2: Pegunungan
  scn_g1_persiapan: sceneMountainColdImg,
  scn_g2_kabut: sceneMountainColdImg,
  scn_g3_energi: gunungImg,
  scn_g4_peralatan: sceneCampSetupImg,
  // Level 3: Sungai & Perbukitan
  scn_s1_debit: sceneRiverHazardImg,
  scn_s2_jembatan: sceneRiverHazardImg,
  scn_s3_istirahat: sungaiImg,
  scn_s4_jalur_bukit: sceneRainStormImg,
  // Level 4: Pantai & Pesisir
  scn_p1_camp: pantaiImg,
  scn_p2_gelombang: pantaiImg,
  scn_p3_panas: pantaiImg,
  scn_p4_lindungi: sceneCampSetupImg,
  // Level 5: Ekspedisi Nusantara
  scn_n1_persiapan: sceneNavigationTrailImg,
  scn_n2_navigasi: sceneRainStormImg,
  scn_n3_darurat: sceneNavigationTrailImg,
  scn_n4_akhir: HW_GO_HERO_IMAGE,
  // Emergency events
  emg_kelelahan: sceneEmergencyFirstAidImg,
  emg_cedera: sceneEmergencyFirstAidImg,
  emg_tersesat: sceneNavigationTrailImg,
  emg_air_habis: sceneEmergencyFirstAidImg,
  emg_tenda_rusak: sceneCampSetupImg,
};

export function resolveHwGoLevelImage(key?: string, customUrl?: string): string {
  const cleanCustom = String(customUrl || '').trim();
  if (
    cleanCustom &&
    (cleanCustom.startsWith('https://') ||
      cleanCustom.startsWith('http://') ||
      cleanCustom.startsWith('/'))
  ) {
    return cleanCustom;
  }
  const normalized = String(key || '').trim().toLowerCase() as HwGoLevelKey;
  return HW_GO_LEVEL_IMAGES[normalized] || heroImg;
}

export function resolveHwGoScenarioImage(
  scenario: HwGoScenario | null | undefined,
  levelKey?: string,
  levelThumbnail?: string
): string {
  if (!scenario) {
    return resolveHwGoLevelImage(levelKey, levelThumbnail);
  }

  const byId = SCENARIO_IMAGE_MAP[scenario.scenarioId];
  if (byId) return byId;

  const haystack = `${scenario.title || ''} ${scenario.description || ''} ${scenario.weatherLabel || ''}`.toLowerCase();

  if (/(cedera|terkilir|p3k|lelah|pingsan|luka|sakit)/.test(haystack)) {
    return sceneEmergencyFirstAidImg;
  }
  if (/(hujan|badai|petir|deras|gerimis)/.test(haystack)) {
    return sceneRainStormImg;
  }
  if (/(tenda|berkemah|matras|tidur|pasak|perkemahan)/.test(haystack)) {
    return sceneCampSetupImg;
  }
  if (/(kompas|peta|tersesat|persimpangan|jalur|evakuasi|briefing|tumbang)/.test(haystack)) {
    return sceneNavigationTrailImg;
  }
  if (/(kabut|dingin|suhu|hipotermia|puncak|gunung)/.test(haystack)) {
    return sceneMountainColdImg;
  }
  if (/(sungai|jembatan|banjir|debit|arus|bukit)/.test(haystack)) {
    return sceneRiverHazardImg;
  }
  if (/(pantai|ombak|gelombang|pasang|pesisir|laut)/.test(haystack)) {
    return pantaiImg;
  }

  return resolveHwGoLevelImage(levelKey, levelThumbnail);
}
