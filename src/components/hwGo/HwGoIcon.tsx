import React from 'react';
import {
  Anchor,
  Award,
  Backpack,
  BedDouble,
  CloudRain,
  Compass,
  Cross,
  Droplets,
  Flame,
  Flashlight,
  Map as MapIcon,
  Megaphone,
  Mountain,
  ShieldCheck,
  Shirt,
  Tent,
  Trees,
  Utensils,
  Waves,
} from 'lucide-react';

interface HwGoIconProps {
  iconKey?: string;
  className?: string;
}

export const HwGoIcon: React.FC<HwGoIconProps> = ({ iconKey, className = 'w-5 h-5' }) => {
  switch (String(iconKey || '').toLowerCase()) {
    case 'tent':
      return <Tent className={className} />;
    case 'backpack':
      return <Backpack className={className} />;
    case 'cloud_rain':
      return <CloudRain className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'map':
      return <MapIcon className={className} />;
    case 'flashlight':
      return <Flashlight className={className} />;
    case 'first_aid':
      return <Cross className={className} />;
    case 'droplets':
      return <Droplets className={className} />;
    case 'utensils':
      return <Utensils className={className} />;
    case 'megaphone':
      return <Megaphone className={className} />;
    case 'shirt':
      return <Shirt className={className} />;
    case 'bed':
      return <BedDouble className={className} />;
    case 'anchor':
      return <Anchor className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'trees':
      return <Trees className={className} />;
    case 'mountain':
      return <Mountain className={className} />;
    case 'waves':
      return <Waves className={className} />;
    case 'shield':
      return <ShieldCheck className={className} />;
    case 'award':
      return <Award className={className} />;
    default:
      return <Compass className={className} />;
  }
};
