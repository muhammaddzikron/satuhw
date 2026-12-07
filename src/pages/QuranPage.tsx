import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { Book, Search, ChevronRight, Volume2, Play, Pause, X, ArrowLeft } from 'lucide-react';
import { quranService } from '../services/quranService';
import { QuranSurah } from '../types';
import LoadingPage from './LoadingPage';

export default function QuranPage() {
  const navigate = useNavigate();
  const [surahs, setSurahs] = useState<QuranSurah[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selection, setSelection] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    const fetchSurahs = async () => {
      const data = await quranService.getSurahList();
      setSurahs(data);
      setLoading(false);
    };
    fetchSurahs();
  }, []);

  const handleSelect = async (nomor: number) => {
    setDetailLoading(true);
    const data = await quranService.getSurahDetail(nomor);
    setSelection(data);
    setDetailLoading(false);
  };

  const filteredSurahs = surahs.filter(s => 
    s.namaLatin.toLowerCase().includes(search.toLowerCase()) || 
    s.nomor.toString().includes(search)
  );

  if (loading) return <LoadingPage />;

  return (
    <div className="space-y-6 pb-20">
      {/* Top Bar & Horizontal Hero Search */}
      <div className="bg-gradient-to-r from-emerald-700 via-teal-600 to-sky-600 text-white p-6 rounded-3xl shadow-lg shadow-teal-600/15">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <button 
              onClick={() => navigate('/')} 
              className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/20 rounded-xl flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer"
              aria-label="Kembali"
            >
              <ArrowLeft size={20} />
            </button>
            <div className="p-2.5 bg-white/15 rounded-2xl text-white shrink-0">
              <Book size={24} />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-white">Al-Qur&apos;an Digital</h2>
              <p className="text-xs text-emerald-50/90">114 Surah lengkap dengan teks Arab, transliterasi, dan terjemahan</p>
            </div>
          </div>

          <div className="relative w-full md:w-80 shrink-0">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
            <input 
              type="text" 
              placeholder="Cari nama atau nomor surah..." 
              value={search || ''}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white text-slate-800 border border-white/30 rounded-2xl py-3 pl-11 pr-10 focus:ring-2 focus:ring-white/40 outline-none text-sm shadow-sm placeholder:text-slate-400"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-700 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filteredSurahs.map((s, i) => (
          <button
            key={`${s.nomor}-${i}`}
            onClick={() => handleSelect(s.nomor)}
            disabled={detailLoading}
            className="flex items-center gap-4 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md hover:border-teal-300 transition-all text-left group cursor-pointer"
          >
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-50 to-sky-50 flex items-center justify-center text-teal-700 font-bold text-xs border border-teal-100 group-hover:from-emerald-600 group-hover:to-sky-600 group-hover:text-white transition-all shrink-0">
              {s.nomor}
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="font-bold text-slate-800 text-sm truncate group-hover:text-teal-700 transition-colors">{s.namaLatin}</h4>
              <p className="text-[11px] text-slate-400 font-medium truncate">{s.jumlahAyat} Ayat • {s.nama}</p>
            </div>
            <ChevronRight size={16} className="text-slate-300 group-hover:text-teal-600 transition-colors shrink-0" />
          </button>
        ))}
      </div>

      {/* Detail Modal */}
      {selection && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm">
          <motion.div 
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            className="bg-white w-full max-w-2xl h-[90vh] sm:h-auto sm:max-h-[85vh] rounded-t-[2.5rem] sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="p-6 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h3 className="text-xl font-display font-bold text-slate-800">{selection.namaLatin}</h3>
                <p className="text-xs text-slate-500">{selection.arti} • {selection.jumlahAyat} Ayat</p>
              </div>
              <button 
                onClick={() => setSelection(null)}
                className="w-10 h-10 rounded-full bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 space-y-6 pb-10">
              <div className="text-center bg-gradient-to-r from-emerald-50/70 to-sky-50/70 border border-teal-100 p-6 rounded-3xl mb-6">
                <p className="text-3xl font-serif text-slate-800 leading-loose">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
              </div>
              
              {(Array.isArray(selection?.ayat) ? selection.ayat : []).map((a: any, i: number) => (
                <div key={`${a.nomorAyat}-${i}`} className="space-y-4 border-b border-slate-100 pb-6">
                  <div className="flex justify-between items-start gap-4">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center text-[11px] font-bold shrink-0">
                      {a.nomorAyat}
                    </div>
                    <p className="text-2xl font-serif text-right text-slate-800 leading-[2.5]">{a.teksArab}</p>
                  </div>
                  <div className="space-y-1 pl-4 border-l-2 border-teal-500/30">
                    <p className="text-[11px] text-teal-700/80 italic">{a.teksLatin}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{a.teksIndonesia}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
