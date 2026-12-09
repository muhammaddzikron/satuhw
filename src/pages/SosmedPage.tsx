import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Share2, Instagram, Youtube, Facebook, MessageCircle, Twitter, Globe, Send, ArrowLeft } from 'lucide-react';
import { sheetsService } from '../services/sheetsService';
import LoadingPage from './LoadingPage';
import {
  parseSosmedList,
  formatPlatformLink,
  getSosmedDisplayName,
  getSosmedVisualStyle,
  pickLatestSingletonContent
} from '../utils/contentUtils';

export default function SosmedPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [sosmed, setSosmed] = useState<any>(null);

  useEffect(() => {
    const fetchSosmed = async () => {
      try {
        const data = await sheetsService.getContents('sosmed');
        const single = pickLatestSingletonContent(data, 'sosmed') || (data.length > 0 ? data[0] : null);
        if (single) setSosmed(single);
      } finally {
        setLoading(false);
      }
    };
    fetchSosmed();

    const handleUpdated = () => {
      try {
        const stored = JSON.parse(localStorage.getItem('contents') || '[]');
        const single = pickLatestSingletonContent(stored, 'sosmed');
        if (single) setSosmed(single);
      } catch {}
    };
    window.addEventListener('hw_contents_updated', handleUpdated);
    window.addEventListener('contents_updated', handleUpdated);
    return () => {
      window.removeEventListener('hw_contents_updated', handleUpdated);
      window.removeEventListener('contents_updated', handleUpdated);
    };
  }, []);

  if (loading) return <LoadingPage />;

  const sosmedItems = parseSosmedList(sosmed);
  const waLink = String(sosmed?.field4 || 'https://chat.whatsapp.com/').trim();

  return (
    <div className="space-y-6 pb-20">
      <div className="flex items-center gap-3.5">
        <button 
          onClick={() => navigate('/')} 
          className="w-10 h-10 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-slate-600 hover:text-teal-700 hover:border-teal-300 transition-colors cursor-pointer shrink-0"
          aria-label="Kembali"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="p-2.5 bg-gradient-to-br from-emerald-50 to-sky-50 text-teal-700 border border-teal-100 rounded-2xl shrink-0">
          <Share2 size={22} />
        </div>
        <div>
          <h2 className="text-2xl font-display font-bold text-slate-800">Media Sosial Resmi</h2>
          <p className="text-xs text-slate-500">Ikuti informasi kegiatan dan publikasi Gerakan Kepanduan Hizbul Wathan</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sosmedItems.map((item, index) => {
            const displayName = getSosmedDisplayName(item);
            const visual = getSosmedVisualStyle(displayName || item.platform);
            const link = formatPlatformLink(displayName || item.platform, item.url);
            const IconComp =
              visual.kind === 'instagram'
                ? Instagram
                : visual.kind === 'youtube'
                ? Youtube
                : visual.kind === 'facebook'
                ? Facebook
                : visual.kind === 'twitter'
                ? Twitter
                : visual.kind === 'telegram'
                ? Send
                : visual.kind === 'whatsapp'
                ? MessageCircle
                : visual.kind === 'website'
                ? Globe
                : Share2;
            return (
              <motion.a
                key={item.id}
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.06 }}
                className="flex flex-col justify-between gap-5 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md hover:border-teal-300 transition-all active:scale-[0.98]"
              >
                <div className="flex items-center justify-between">
                  <div className={`w-14 h-14 rounded-2xl ${visual.colorClass} text-white flex items-center justify-center shadow-lg`}>
                    <IconComp size={28} />
                  </div>
                  <div className="w-9 h-9 bg-slate-50 rounded-full flex items-center justify-center text-slate-400">
                    <Share2 size={15} />
                  </div>
                </div>
                <div>
                  <h4 className="font-bold text-slate-800 text-base truncate">{displayName}</h4>
                  <p className="text-xs text-slate-500 font-medium truncate mt-0.5">{item.url}</p>
                </div>
              </motion.a>
            );
          })}
        </div>

        <div className="lg:col-span-4 p-7 bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-800 rounded-3xl text-center flex flex-col justify-center space-y-4 shadow-xl text-white">
          <h3 className="text-white text-lg font-display font-bold">Gabung Komunitas HW</h3>
          <p className="text-emerald-50/85 text-xs leading-relaxed">Dapatkan info terbaru seputar pelatihan, kegiatan, dan warta HW langsung di genggamanmu.</p>
          <a 
            href={waLink || 'https://chat.whatsapp.com/'}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3.5 px-4 bg-white text-teal-800 font-bold text-xs rounded-2xl shadow-lg hover:bg-emerald-50 transition-colors flex items-center justify-center gap-2"
          >
            <MessageCircle size={18} />
            Gabung Grup WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
