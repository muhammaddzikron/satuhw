import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Phone, Globe, MapPin, MessageCircle, ChevronRight, ArrowLeft } from 'lucide-react';
import { sheetsService } from '../services/sheetsService';
import LoadingPage from './LoadingPage';
import { parseKontakData, pickLatestSingletonContent } from '../utils/contentUtils';

const ContactItem = ({ icon: Icon, label, value, color, link }: { icon: any, label: string, value: string, color: string, link?: string }) => {
  const content = (
    <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm flex items-center gap-4 hover:shadow-md transition-all">
      <div className={`w-12 h-12 rounded-2xl ${color} text-white flex items-center justify-center shadow-lg`}>
        <Icon size={24} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.15em]">{label}</p>
        <p className="text-sm font-bold text-gray-800 truncate">{value}</p>
      </div>
      {link && (
        <div className="text-gray-300 group-hover:text-hw-green transition-colors">
          <ChevronRight size={20} />
        </div>
      )}
    </div>
  );

  if (!link || link === '#') {
    return <div>{content}</div>;
  }

  return (
    <a href={link} target="_blank" rel="noopener noreferrer" className="group block">
      {content}
    </a>
  );
};

export default function ContactPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [kontak, setKontak] = useState<any>(null);

  useEffect(() => {
    const fetchKontak = async () => {
      try {
        const data = await sheetsService.getContents('kontak');
        const single = pickLatestSingletonContent(data, 'kontak') || (data.length > 0 ? data[0] : null);
        if (single) setKontak(single);
      } finally {
        setLoading(false);
      }
    };
    fetchKontak();

    const handleUpdated = () => {
      try {
        const stored = JSON.parse(localStorage.getItem('contents') || '[]');
        const single = pickLatestSingletonContent(stored, 'kontak');
        if (single) setKontak(single);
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

  const kontakInfo = parseKontakData(kontak);

  return (
    <div className="space-y-6 pb-14">
      <div className="flex items-center gap-3.5">
        <button 
          onClick={() => navigate('/')} 
          className="w-10 h-10 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-slate-600 hover:text-teal-700 hover:border-teal-300 transition-colors cursor-pointer shrink-0"
          aria-label="Kembali"
        >
          <ArrowLeft size={20} />
        </button>
        <div>
          <h2 className="text-2xl font-display font-black text-slate-800">Hubungi Kami</h2>
          <p className="text-xs sm:text-sm text-slate-500">Kami siap melayani pertanyaan seputar materi, pelatihan, dan sistem HW Jawa Tengah.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between gap-4">
          <ContactItem 
            icon={MessageCircle} 
            label="WhatsApp" 
            value={kontakInfo.noWa} 
            color="bg-emerald-600" 
            link={kontakInfo.waLink} 
          />
          <ContactItem 
            icon={Phone} 
            label="Nama Kontak" 
            value={kontakInfo.namaKontak} 
            color="bg-teal-600" 
          />
          <ContactItem 
            icon={Globe} 
            label="Website Resmi" 
            value={kontakInfo.website} 
            color="bg-sky-600" 
            link={kontakInfo.websiteLink} 
          />
        </div>

        <div className="lg:col-span-5 bg-gradient-to-br from-emerald-800 via-teal-800 to-sky-900 p-8 rounded-3xl text-white flex flex-col justify-center relative overflow-hidden shadow-xl">
          <div className="relative z-10 flex flex-col items-center text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20">
              <MapPin size={30} />
            </div>
            <div className="space-y-1.5">
              <h4 className="text-lg font-display font-bold">{kontakInfo.namaKontak}</h4>
              <p className="text-xs text-white/80 leading-relaxed max-w-xs mx-auto">
                {kontakInfo.alamatKantor}
              </p>
            </div>
            <a
              href={kontakInfo.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block px-6 py-3 bg-white text-teal-900 font-bold text-xs rounded-xl shadow-lg hover:scale-105 transition-transform"
            >
              Buka di Google Maps
            </a>
          </div>
          
          {/* Background blobs */}
          <div className="absolute top-[-40px] right-[-40px] w-48 h-48 bg-emerald-400/20 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute bottom-[-40px] left-[-40px] w-48 h-48 bg-sky-400/20 rounded-full blur-3xl pointer-events-none"></div>
        </div>
      </div>
    </div>
  );
}
