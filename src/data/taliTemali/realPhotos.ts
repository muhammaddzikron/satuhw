import simpulMatiImg from '../../assets/images/knot_simpul_mati_1797935701584.jpg';
import simpulHidupImg from '../../assets/images/knot_simpul_hidup_1797935702742.jpg';
import simpulPangkalImg from '../../assets/images/knot_simpul_pangkal_v2_1797935743343.jpg';
import simpulJangkarImg from '../../assets/images/knot_simpul_jangkar_1797935703801.jpg';
import simpulAnyamImg from '../../assets/images/knot_simpul_anyam_1797935743352.jpg';
import simpulTiangImg from '../../assets/images/knot_simpul_tiang_1797935743722.jpg';
import simpulDelapanImg from '../../assets/images/knot_simpul_delapan_1797935745162.jpg';
import simpulUjungTaliImg from '../../assets/images/knot_simpul_ujung_tali_1797935745866.jpg';
import simpulTambatImg from '../../assets/images/knot_simpul_tambat_1797935744568.jpg';
import simpulDuaSetengahLilitImg from '../../assets/images/knot_simpul_dua_hitch_1797935748262.jpg';

import simpulAnyamBergandaImg from '../../assets/images/knot_anyam_ganda_1797935784296.jpg';
import simpulDelapanGandaImg from '../../assets/images/knot_delapan_ganda_1797935783953.jpg';
import simpulKembarImg from '../../assets/images/knot_simpul_kembar_1797935784058.jpg';
import simpulNelayanGandaImg from '../../assets/images/knot_nelayan_ganda_1797935784096.jpg';
import simpulEratImg from '../../assets/images/knot_simpul_erat_1797935784448.jpg';
import simpulKursiImg from '../../assets/images/knot_simpul_kursi_1797935832692.jpg';
import simpulPengaturTendaImg from '../../assets/images/knot_pengatur_tenda_1797935831025.jpg';
import simpulPrusikImg from '../../assets/images/knot_simpul_prusik_1797935832625.jpg';
import simpulRantaiImg from '../../assets/images/knot_simpul_rantai_1797935835644.jpg';
import simpulTurkiImg from '../../assets/images/knot_simpul_turki_1797935833888.jpg';

import ikatanPalangImg from '../../assets/images/lashing_ikatan_palang_1797935868236.jpg';
import ikatanSilangImg from '../../assets/images/lashing_ikatan_silang_1797935869850.jpg';
import ikatanCanggahImg from '../../assets/images/lashing_ikatan_canggah_1797935870069.jpg';
import ikatanKakiTigaImg from '../../assets/images/lashing_kaki_tiga_1797935869696.jpg';
import ikatanSambungTongkatImg from '../../assets/images/lashing_sambung_tongkat_1797935869539.jpg';
import ikatanLantaiImg from '../../assets/images/lashing_ikatan_lantai_1797935871232.jpg';

import { KnotId, LashingId } from './types';

export const KNOT_REAL_PHOTOS: Record<KnotId, string> = {
  'simpul-mati': simpulMatiImg,
  'simpul-hidup': simpulHidupImg,
  'simpul-pangkal': simpulPangkalImg,
  'simpul-jangkar': simpulJangkarImg,
  'simpul-anyam': simpulAnyamImg,
  'simpul-tiang': simpulTiangImg,
  'simpul-delapan': simpulDelapanImg,
  'simpul-ujung-tali': simpulUjungTaliImg,
  'simpul-tambat': simpulTambatImg,
  'simpul-dua-setengah-lilit': simpulDuaSetengahLilitImg,
  'simpul-anyam-berganda': simpulAnyamBergandaImg,
  'simpul-delapan-ganda': simpulDelapanGandaImg,
  'simpul-kembar': simpulKembarImg,
  'simpul-nelayan-ganda': simpulNelayanGandaImg,
  'simpul-erat': simpulEratImg,
  'simpul-kursi': simpulKursiImg,
  'simpul-pengatur-tenda': simpulPengaturTendaImg,
  'simpul-prusik': simpulPrusikImg,
  'simpul-rantai': simpulRantaiImg,
  'simpul-turki': simpulTurkiImg,
};

export const LASHING_REAL_PHOTOS: Record<LashingId, string> = {
  'ikatan-palang': ikatanPalangImg,
  'ikatan-silang': ikatanSilangImg,
  'ikatan-canggah': ikatanCanggahImg,
  'ikatan-kaki-tiga': ikatanKakiTigaImg,
  'ikatan-sambung-tongkat': ikatanSambungTongkatImg,
  'ikatan-lantai': ikatanLantaiImg,
};
