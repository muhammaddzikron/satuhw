import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { BookOpen, MapPin, Calendar, Users, Shield, Flag, ArrowLeft, Award, Compass } from 'lucide-react';
import { sheetsService } from '../services/sheetsService';
import { Content } from '../types';
import { sanitizeArticleHtml } from '../utils/articleUtils';
import LoadingPage from './LoadingPage';

const DEFAULT_PROFIL = `Gerakan Kepanduan Hizbul Wathan (HW) merupakan organisasi otonom Muhammadiyah yang bergerak di bidang pendidikan kepanduan. Hizbul Wathan didirikan untuk membina anak, remaja, dan pemuda agar memiliki akidah yang kuat, berakhlak mulia, berjiwa kepemimpinan, mandiri, disiplin, serta siap menjadi kader persyarikatan, umat, dan bangsa.

Nama “Hizbul Wathan” berasal dari bahasa Arab yang berarti “Pembela Tanah Air” atau “Golongan Pecinta Tanah Air”. Organisasi ini berakar dari gerakan kepanduan yang dirintis oleh KH Ahmad Dahlan pada tahun 1918. Awalnya bernama Padvinder Muhammadiyah, kemudian pada 30 Januari 1920 resmi menggunakan nama Hizbul Wathan.

Sebagai gerakan kepanduan Islam, HW menjadikan Al-Qur’an dan As-Sunnah sebagai landasan utama dalam membentuk karakter generasi muda. Melalui berbagai kegiatan kepanduan, pelatihan kepemimpinan, pengabdian masyarakat, petualangan alam terbuka, dan pendidikan keterampilan hidup, HW berupaya melahirkan kader yang beriman, berilmu, berakhlak, serta memiliki semangat pengabdian kepada agama, bangsa, dan kemanusiaan.

Kwartir Wilayah Gerakan Kepanduan Hizbul Wathan Jawa Tengah merupakan struktur kepemimpinan Hizbul Wathan tingkat Provinsi Jawa Tengah yang bertugas mengoordinasikan, membina, dan mengembangkan gerakan kepanduan Hizbul Wathan di seluruh kabupaten dan kota di Jawa Tengah.

Sebagai salah satu wilayah dengan basis Muhammadiyah yang kuat, HW Jawa Tengah memiliki peran strategis dalam kaderisasi generasi muda melalui pendidikan kepanduan yang berlandaskan nilai-nilai Islam berkemajuan. Kwarwil HW Jawa Tengah menjadi pusat koordinasi berbagai program pelatihan, pengembangan kader, kegiatan kepanduan, serta penguatan organisasi di tingkat daerah hingga qabilah.

Kwartir Wilayah Gerakan Kepanduan Hizbul Wathan Jawa Tengah hadir sebagai wadah pembinaan generasi muda Muhammadiyah yang unggul, berkarakter, dan berdaya saing. Dengan semangat kepanduan Islami, Kwarwil HW Jawa Tengah terus bergerak dan menggerakkan kader-kader terbaik untuk menjadi pelopor, pelangsung, dan penyempurna perjuangan Muhammadiyah dalam mewujudkan masyarakat Islam yang sebenar-benarnya.`;

const REMOVED_PROFIL_LINES = new Set([
  'Saat ini Kwartir Wilayah Gerakan Kepanduan Hizbul Wathan Jawa Tengah dipimpin oleh:',
  'Ketua: Taufiq',
  'Sekretaris: Muhammad Dzikron',
  'Di bawah kepemimpinan tersebut, Kwarwil HW Jawa Tengah terus mengembangkan program-program kaderisasi yang adaptif terhadap perkembangan zaman dengan tetap menjaga nilai-nilai dasar kepanduan Hizbul Wathan dan ideologi Muhammadiyah.'
]);

export default function AboutPage() {
  const navigate = useNavigate();
  const [content, setContent] = useState<Content | null>(null);
  const [loading, setLoading] = useState(true);
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    const fetchContent = async () => {
      const data = await sheetsService.getContents('profil');
      if (data.length > 0) setContent(data[0]);
      setLoading(false);
    };
    fetchContent();
  }, []);

  if (loading) return <LoadingPage />;

  const hasHtmlMarkup = Boolean(content?.field2 && /<[a-z][\s\S]*>/i.test(content.field2));
  const isOldDefault = !hasHtmlMarkup && Boolean(
    content?.field2 && (
      content.field2.includes('(disingkat HW)') ||
      (
        content.field2.includes('Gerakan Kepanduan Hizbul Wathan (HW) merupakan organisasi otonom Muhammadiyah') &&
        !content.field2.includes('Kwartir Wilayah Gerakan Kepanduan Hizbul Wathan Jawa Tengah hadir')
      )
    )
  );
  const rawProfilText = (!content?.field2 || isOldDefault) ? DEFAULT_PROFIL : content.field2;
  const isRichArticleHtml = /<[a-z][\s\S]*>/i.test(rawProfilText);
  const sanitizedProfilHtml = isRichArticleHtml ? sanitizeArticleHtml(rawProfilText) : '';
  const profilParagraphs = !isRichArticleHtml
    ? rawProfilText
        .split('\n')
        .map((p) => p.trim())
        .filter((p) => p !== '' && !REMOVED_PROFIL_LINES.has(p))
    : [];
  const profilHeading = (content?.field3 || '').trim() || 'Profil Gerakan Kepanduan';
  const coverUrl = content?.field1 && !content.field1.includes('unsplash.com') ? content.field1 : '';

  return (
    <div className="space-y-6 pb-10">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:text-teal-700 hover:border-teal-300 transition-colors text-xs font-bold shadow-2xs cursor-pointer"
          >
            <ArrowLeft size={16} />
            <span>Beranda</span>
          </button>
          <div>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900">Profil Hizbul Wathan</h2>
            <p className="text-xs text-slate-500">Sejarah, Filosofi & Kwartir Wilayah Jawa Tengah</p>
          </div>
        </div>
      </div>

      {/* Horizontal Hero Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-700 text-white shadow-lg border border-emerald-600/30 min-h-[210px] flex items-end">
        {coverUrl && !coverFailed && (
          <img
            src={coverUrl}
            className="absolute inset-0 w-full h-full object-cover opacity-35"
            alt="Profil Hizbul Wathan"
            onError={() => setCoverFailed(true)}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-emerald-950/75 via-teal-900/55 to-sky-900/60" />
        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col justify-end gap-4">
          <div className="space-y-2 max-w-3xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm border border-white/20 text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              <Flag size={13} /> Organisasi Otonom Muhammadiyah
            </span>
            <h1 className="text-2xl sm:text-3xl font-display font-black leading-tight text-white">
              Mengenal Gerakan Kepanduan Hizbul Wathan
            </h1>
            <p className="text-xs sm:text-sm text-sky-100/95 leading-relaxed">
              Pembela Tanah Air — Membina generasi berakidah kuat, berakhlak mulia, disiplin, dan siap mengabdi bagi persyarikatan, umat, dan bangsa.
            </p>
          </div>
        </div>
      </div>

      {/* Horizontal Split Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar Highlights */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-4 space-y-4"
        >
          <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-sky-600 text-white flex items-center justify-center shrink-0">
                <Users size={18} />
              </div>
              <div>
                <h3 className="text-sm font-display font-bold text-slate-900">Pimpinan Kwarwil Jateng</h3>
                <p className="text-[11px] text-slate-500">Periode Aktif Jawa Tengah</p>
              </div>
            </div>
            <div className="space-y-2.5">
              <div className="bg-gradient-to-r from-emerald-50/80 to-teal-50/70 p-3.5 rounded-2xl border border-emerald-100">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">Ketua Kwarwil HW Jateng</span>
                <span className="text-sm font-black text-slate-900">Taufiq</span>
              </div>
              <div className="bg-gradient-to-r from-teal-50/80 to-sky-50/70 p-3.5 rounded-2xl border border-sky-100">
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 block">Sekretaris Kwarwil HW Jateng</span>
                <span className="text-sm font-black text-slate-900">Muhammad Dzikron</span>
              </div>
            </div>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-3">
            <h3 className="text-sm font-display font-bold text-slate-900">Pilar Kepanduan Islami</h3>
            <div className="space-y-2.5 text-xs text-slate-600">
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50">
                <BookOpen size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-800">Landasan Utama</p>
                  <p className="text-slate-500">Al-Qur&apos;an dan As-Sunnah dengan prinsip Islam berkemajuan.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50">
                <Calendar size={16} className="text-teal-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-800">Tonggak Sejarah</p>
                  <p className="text-slate-500">Dirintis KH Ahmad Dahlan (1918), resmi bernama Hizbul Wathan pada 30 Januari 1920.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50">
                <Compass size={16} className="text-sky-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-800">Misi Kaderisasi</p>
                  <p className="text-slate-500">Menyiapkan kader pelopor, pelangsung, dan penyempurna perjuangan Muhammadiyah.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50">
                <MapPin size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-800">Sekretariat Wilayah</p>
                  <p className="text-slate-500">Jl. Singosari No. 33, Semarang Selatan, Kota Semarang, Jawa Tengah.</p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Right Main Narrative */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="lg:col-span-8 bg-white p-6 sm:p-8 rounded-3xl border border-slate-200/80 shadow-xs space-y-5"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 via-teal-600 to-sky-600 text-white flex items-center justify-center shrink-0">
                <Shield size={20} />
              </div>
              <div>
                <h3 className="text-lg sm:text-xl font-display font-bold text-slate-900">{profilHeading}</h3>
                <p className="text-xs text-slate-500">Jati Diri, Sejarah &amp; Kiprah di Jawa Tengah</p>
              </div>
            </div>
            <Award size={20} className="text-teal-600 hidden sm:block" />
          </div>

          {isRichArticleHtml ? (
            <div
              className="article-prose profil-prose max-w-none"
              dangerouslySetInnerHTML={{ __html: sanitizedProfilHtml }}
            />
          ) : (
            <div className="text-sm text-slate-700 leading-relaxed space-y-4 text-justify">
              {profilParagraphs.map((p, i) => (
                <p key={`p-${i}`}>
                  {p}
                </p>
              ))}
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
