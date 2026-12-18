import React, { useEffect, useState } from 'react';
import { Award, BookOpen, KeyRound, RefreshCw, Table2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { SandiId, SandiOptions } from '../../utils/sandi/types';
import { SandiEnsiklopediaTab } from './SandiEnsiklopediaTab';
import { SandiKonverterTab } from './SandiKonverterTab';
import { SandiLatihanTab } from './SandiLatihanTab';
import { SandiReferensiTab } from './SandiReferensiTab';

type SandiTab = 'konverter' | 'ensiklopedia' | 'referensi' | 'latihan';

interface SandiKepanduanModuleProps {
  initialInput?: string;
  prefillKey?: number;
}

const TABS: {
  id: SandiTab;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}[] = [
  { id: 'konverter', label: 'Konverter', icon: RefreshCw },
  { id: 'ensiklopedia', label: 'Ensiklopedia', icon: BookOpen },
  { id: 'referensi', label: 'Referensi', icon: Table2 },
  { id: 'latihan', label: 'Latihan', icon: Award },
];

export const SandiKepanduanModule: React.FC<SandiKepanduanModuleProps> = ({
  initialInput = '',
  prefillKey = 0,
}) => {
  const [activeTab, setActiveTab] = useState<SandiTab>('konverter');
  const [selectedId, setSelectedId] = useState<SandiId>('az');
  const [encyclopediaDetailId, setEncyclopediaDetailId] = useState<SandiId | null>(null);
  const [inputText, setInputText] = useState(initialInput);
  const [options, setOptions] = useState<SandiOptions>({
    caesarShift: 3,
    geserShift: 5,
    nomorPattern: 'telepon',
    bacaPattern: 'zigzag',
    bacaCols: 4,
    koordinatSize: '5x6',
    matematikaOp: 'tambah',
    matematikaKey: 5,
    matematikaMul: 2,
    cerminMode: 'visual',
  });

  useEffect(() => {
    if (initialInput) {
      setInputText(initialInput);
      setActiveTab('konverter');
    }
  }, [initialInput, prefillKey]);

  const handleOpenReference = (id: SandiId) => {
    setSelectedId(id);
    setActiveTab('referensi');
  };

  const handleOpenEncyclopedia = (id: SandiId) => {
    setSelectedId(id);
    setEncyclopediaDetailId(id);
    setActiveTab('ensiklopedia');
  };

  const handleTryConvert = (id: SandiId, sampleInput: string) => {
    setSelectedId(id);
    setInputText(sampleInput);
    setActiveTab('konverter');
  };

  return (
    <section
      aria-label="Sandi Kepanduan HW"
      className="bg-white border border-slate-200/90 rounded-3xl shadow-xs overflow-hidden"
    >
      {/* Module Header */}
      <div className="bg-gradient-to-r from-emerald-800 via-teal-700 to-sky-700 text-white p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center text-amber-200 shrink-0">
              <KeyRound size={24} />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-lg sm:text-xl tracking-tight text-white">
                SANDI KEPANDUAN HW
              </h2>
              <p className="text-xs sm:text-sm text-emerald-50/90 mt-0.5">
                Kenali, Buat, Baca, dan Pecahkan Berbagai Sandi Kepanduan.
              </p>
            </div>
          </div>

          {/* 4 Main Tabs */}
          <nav
            aria-label="Navigasi Sandi Kepanduan HW"
            className="grid grid-cols-2 sm:flex items-center gap-1.5 bg-white/15 p-1.5 rounded-2xl border border-white/20"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (tab.id !== 'ensiklopedia') setEncyclopediaDetailId(null);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer',
                    active
                      ? 'bg-white text-emerald-900 shadow-xs'
                      : 'text-white/90 hover:bg-white/15'
                  )}
                >
                  <Icon size={14} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Tab Body */}
      <div className="p-4 sm:p-6">
        {activeTab === 'konverter' && (
          <SandiKonverterTab
            selectedId={selectedId}
            onSelectId={setSelectedId}
            inputText={inputText}
            onInputTextChange={setInputText}
            options={options}
            onOptionsChange={setOptions}
            onOpenReference={handleOpenReference}
            onOpenEncyclopedia={handleOpenEncyclopedia}
          />
        )}

        {activeTab === 'ensiklopedia' && (
          <SandiEnsiklopediaTab
            detailId={encyclopediaDetailId}
            onSelectDetail={setEncyclopediaDetailId}
            options={options}
            onTryConvert={handleTryConvert}
            onOpenReference={handleOpenReference}
          />
        )}

        {activeTab === 'referensi' && (
          <SandiReferensiTab
            selectedId={selectedId}
            onSelectId={setSelectedId}
            options={options}
            onOptionsChange={setOptions}
            onTryConvert={handleTryConvert}
          />
        )}

        {activeTab === 'latihan' && <SandiLatihanTab />}
      </div>
    </section>
  );
};
