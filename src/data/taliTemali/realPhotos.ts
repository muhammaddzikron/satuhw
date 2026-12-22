import simpulTiangImg from '../../assets/images/knot_simpul_tiang_1797935743722.jpg';
import simpulDelapanImg from '../../assets/images/knot_simpul_delapan_1797935745162.jpg';
import simpulUjungTaliImg from '../../assets/images/knot_simpul_ujung_tali_1797935745866.jpg';
import simpulTambatImg from '../../assets/images/knot_simpul_tambat_1797935744568.jpg';
import simpulDuaSetengahLilitImg from '../../assets/images/knot_simpul_dua_hitch_1797935748262.jpg';

import simpulAnyamBergandaImg from '../../assets/images/knot_anyam_ganda_1797935784296.jpg';
import simpulDelapanGandaImg from '../../assets/images/knot_delapan_ganda_1797935783953.jpg';
import simpulKembarImg from '../../assets/images/knot_simpul_kembar_1797935784058.jpg';
import simpulEratImg from '../../assets/images/knot_simpul_erat_1797935784448.jpg';
import simpulKursiImg from '../../assets/images/knot_simpul_kursi_1797935832692.jpg';
import simpulPengaturTendaImg from '../../assets/images/knot_pengatur_tenda_1797935831025.jpg';
import simpulPrusikImg from '../../assets/images/knot_simpul_prusik_1797935832625.jpg';
import simpulRantaiImg from '../../assets/images/knot_simpul_rantai_1797935835644.jpg';
import simpulTurkiImg from '../../assets/images/knot_simpul_turki_1797935833888.jpg';

import ikatanSambungTongkatImg from '../../assets/images/lashing_sambung_tongkat_1797935869539.jpg';
import ikatanLantaiImg from '../../assets/images/lashing_ikatan_lantai_1797935871232.jpg';

import { KnotId, LashingId } from './types';

export const KNOT_REAL_PHOTOS: Record<KnotId, string> = {
  'simpul-mati': '/assets/aistudio/Simpul_Mati_1a8c6c83.webp',
  'simpul-hidup': '/assets/aistudio/Simpul_Hidup_c2eabd3c.webp',
  'simpul-pangkal': '/assets/aistudio/Simpul_Pangkal_4abc240d.webp',
  'simpul-jangkar': '/assets/aistudio/Simpul_Jangkar_8d409f8e.webp',
  'simpul-anyam': '/assets/aistudio/Simpul_Anyam_a2bda99e.webp',
  'simpul-tiang': simpulTiangImg,
  'simpul-delapan': simpulDelapanImg,
  'simpul-ujung-tali': simpulUjungTaliImg,
  'simpul-tambat': simpulTambatImg,
  'simpul-dua-setengah-lilit': simpulDuaSetengahLilitImg,
  'simpul-anyam-berganda': simpulAnyamBergandaImg,
  'simpul-delapan-ganda': simpulDelapanGandaImg,
  'simpul-kembar': simpulKembarImg,
  'simpul-nelayan-ganda': '/assets/aistudio/Simpul_Nelayan_ac1da4bb.webp',
  'simpul-erat': simpulEratImg,
  'simpul-kursi': simpulKursiImg,
  'simpul-pengatur-tenda': simpulPengaturTendaImg,
  'simpul-prusik': simpulPrusikImg,
  'simpul-rantai': simpulRantaiImg,
  'simpul-turki': simpulTurkiImg,
};

export const LASHING_REAL_PHOTOS: Record<LashingId, string> = {
  'ikatan-palang': '/assets/aistudio/Ikatan_Palang_a6bfedc2.webp',
  'ikatan-silang': '/assets/aistudio/Ikatan_Silang_2015002c.webp',
  'ikatan-canggah': '/assets/aistudio/Ikatan_Canggah_ccbb581f.webp',
  'ikatan-kaki-tiga': '/assets/aistudio/Ikatan_Kaki_Tiga_c8640c08.webp',
  'ikatan-sambung-tongkat': ikatanSambungTongkatImg,
  'ikatan-lantai': ikatanLantaiImg,
};
