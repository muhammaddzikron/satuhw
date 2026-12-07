import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Share2, Instagram, Youtube, Facebook, MessageCircle, Twitter, ArrowLeft } from 'lucide-react';
import { sheetsService } from '../services/sheetsService';
import LoadingPage from './LoadingPage';

export default function SosmedPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [sosmed, setSosmed] = useState<any>(null);
  const [waLink, setWaLink] = useState('https://chat.whatsapp.com/L7r0U0u0U0u0U0u0U0u0');

  useEffect(() => {
    const fetchSosmed = async () => {
      try {
        const data = await sheetsService.getContents('sosmed');
        if (data.length > 0) {
          setSosmed(data[0]);
          if (data[0].field4) setWaLink(data[0].field4);
        }
      } finally {
        setLoading(false);
      }
    };
    fetchSosmed();
  }, []);

  if (loading) return <LoadingPage />;

  const SOSMED_ITEMS = [
    { name: 'Instagram', handle: sosmed?.field1 || '@hw_pusat', icon: Instagram, color: 'bg-gradient-to-tr from-yellow-400 via-red-500 to-purple-500', link: (typeof sosmed?.field1 === 'string' && sosmed.field1.startsWith('http')) ? sosmed.field1 : `https://instagram.com/${String(sosmed?.field1 || 'hw_pusat').replace('@', '')}` },
    { name: 'Tiktok', handle: sosmed?.field2 || '@hw_pusat', icon: Share2, color: 'bg-black', link: (typeof sosmed?.field2 === 'string' && sosmed.field2.startsWith('http')) ? sosmed.field2 : `https://tiktok.com/@${String(sosmed?.field2 || 'hw_pusat').replace('@', '')}` },
    { name: 'YouTube', handle: sosmed?.field3 || 'Hizbul Wathan TV', icon: Youtube, color: 'bg-red-600', link: (typeof sosmed?.field3 === 'string' && sosmed.field3.startsWith('http')) ? sosmed.field3 : `https://youtube.com/channel/${sosmed?.field3 || ''}` },
  ];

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
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {SOSMED_ITEMS.map((item, index) => (
            <motion.a
              key={item.name}
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.08 }}
              className="flex flex-col justify-between gap-5 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md hover:border-teal-300 transition-all active:scale-[0.98]"
            >
              <div className="flex items-center justify-between">
                <div className={`w-14 h-14 rounded-2xl ${item.color} text-white flex items-center justify-center shadow-lg`}>
                  <item.icon size={28} />
                </div>
                <div className="w-9 h-9 bg-slate-50 rounded-full flex items-center justify-center text-slate-400">
                  <Share2 size={15} />
                </div>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-base">{item.name}</h4>
                <p className="text-xs text-slate-500 font-medium truncate mt-0.5">{item.handle}</p>
              </div>
            </motion.a>
          ))}
        </div>

        <div className="lg:col-span-4 p-7 bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-800 rounded-3xl text-center flex flex-col justify-center space-y-4 shadow-xl text-white">
          <h3 className="text-white text-lg font-display font-bold">Gabung Komunitas HW</h3>
          <p className="text-emerald-50/85 text-xs leading-relaxed">Dapatkan info terbaru seputar pelatihan, kegiatan, dan warta HW langsung di genggamanmu.</p>
          <a 
            href={waLink}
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
