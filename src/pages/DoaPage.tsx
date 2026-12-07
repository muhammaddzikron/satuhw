import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Heart, Search, ChevronRight, X, ArrowLeft } from 'lucide-react';
import { sheetsService } from '../services/sheetsService';
import { Content } from '../types';
import LoadingPage from './LoadingPage';

export default function DoaPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<any>(null);
  const [doaList, setDoaList] = useState<Content[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDoa = async () => {
      try {
        const data = await sheetsService.getContents('doa');
        setDoaList(data);
      } finally {
        setLoading(false);
      }
    };
    fetchDoa();
  }, []);

  const filteredDoa = doaList.filter(d => 
    (d.field2 || '').toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <LoadingPage />;

  return (
    <div className="space-y-6 pb-16">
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
            <div className="p-2.5 bg-white/15 text-white rounded-2xl shrink-0">
              <Heart size={24} />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-white">Kumpulan Doa</h2>
              <p className="text-xs text-emerald-50/90">Doa harian dan tuntunan spiritual pandu Hizbul Wathan</p>
            </div>
          </div>

          <div className="relative w-full md:w-80 shrink-0">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
            <input 
              type="text" 
              placeholder="Cari doa harian..." 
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredDoa.length === 0 ? (
          <div className="sm:col-span-2 lg:col-span-3 p-10 text-center bg-white rounded-3xl border border-slate-100 text-slate-400 text-sm italic">
            Belum ada doa tersedia
          </div>
        ) : filteredDoa.map((doa, i) => (
          <button
            key={`doa-${doa.id}-${i}`}
            onClick={() => setSelected(doa)}
            className="flex items-center justify-between bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md hover:border-teal-300 transition-all text-left group cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-50 to-sky-50 text-teal-700 border border-teal-100 flex items-center justify-center shrink-0 group-hover:from-emerald-600 group-hover:to-sky-600 group-hover:text-white transition-all">
                <Heart size={18} />
              </div>
              <div className="min-w-0">
                <h4 className="font-bold text-slate-800 text-sm truncate group-hover:text-teal-700 transition-colors">{doa.field2}</h4>
                <p className="text-[11px] text-slate-400 font-medium">Harian • Spiritual</p>
              </div>
            </div>
            <ChevronRight size={18} className="text-slate-300 group-hover:text-teal-600 shrink-0 transition-colors" />
          </button>
        ))}
      </div>

      {selected && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-6 bg-black/60 backdrop-blur-sm">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white w-full max-w-lg rounded-3xl p-7 sm:p-8 space-y-6 relative shadow-2xl"
          >
            <button 
              onClick={() => setSelected(null)}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
            >
              <X size={18} />
            </button>
            <div className="text-center space-y-3">
              <div className="w-12 h-12 bg-emerald-50 text-teal-700 rounded-2xl flex items-center justify-center mx-auto border border-teal-100">
                <Heart size={24} />
              </div>
              <h3 className="text-xl font-display font-bold text-slate-800">{selected.field2}</h3>
            </div>
            
            <div className="space-y-5 bg-slate-50 p-6 rounded-3xl border border-slate-100 max-h-[60vh] overflow-y-auto">
              <p className="text-2xl font-serif text-right text-slate-800 leading-loose">{selected.field1}</p>
              <div className="space-y-2">
                {selected.field3 && (
                  <p className="text-xs text-teal-700 font-bold italic leading-relaxed">{selected.field3}</p>
                )}
                {selected.field4 && (
                  <>
                    <div className="h-px bg-slate-200"></div>
                    <p className="text-xs text-slate-600 leading-relaxed">&ldquo;{selected.field4}&rdquo;</p>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
